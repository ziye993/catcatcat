import {
  dist,
  isPlayZoneDecor,
  pathLength,
  playDurationSec,
  pointAtLength,
  startingFishAfterRoute,
  type CatState,
  type DecorElement,
  type GameMap,
  type LeaderboardEntry,
  type Point,
  type SupplyRuntime,
  type SupplyType,
} from '@catcatcat/shared';

type SimPlayer = {
  id: string;
  nickname: string;
  heroId: string | null;
  color: string;
  route: Point[];
};

type PlayInternal = {
  zoneId: string;
  targetX: number;
  targetY: number;
  leaveX: number;
  leaveY: number;
  leaveProgress: number;
  lingerLeft: number;
  peakExtra: number;
  phase: 'to' | 'linger' | 'back';
};

type InternalCat = CatState & {
  routeLength: number;
  visitedSupplies: Set<string>;
  visitedPlayZones: Set<string>;
  play: PlayInternal | null;
};

type SupplyInternal = SupplyRuntime & {
  arrivalOrder: string[];
  nextIdx: number;
  collectAcc: number;
};

export type SimSnapshot = {
  cats: CatState[];
  supplies: SupplyRuntime[];
  elapsedSec: number;
  finished: boolean;
  leaderboard: LeaderboardEntry[];
};

export class GameSimulator {
  private readonly map: GameMap;
  private readonly cats = new Map<string, InternalCat>();
  private readonly players: SimPlayer[];
  private supplies: SupplyInternal[];
  private elapsedSec = 0;
  private finished = false;
  private readonly robCooldown = new Map<string, number>();

  constructor(map: GameMap, players: SimPlayer[]) {
    this.map = map;
    this.players = players;
    this.supplies = map.elements.supplies.map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      remaining: s.fish,
      capacity: s.fish,
      supplyType: (s.supplyType ?? 'fish') as SupplyType,
      arrivalOrder: [],
      nextIdx: 0,
      collectAcc: 0,
    }));
    for (const p of players) {
      const start = p.route[0] ?? { x: 0, y: 0 };
      const routeLen = pathLength(p.route);
      const { startFish } = startingFishAfterRoute({
        initialFish: map.config.initialFish,
        routeLengthPx: routeLen,
        pxPerFish: map.config.pxPerFish,
      });
      this.cats.set(p.id, {
        playerId: p.id,
        x: start.x,
        y: start.y,
        fish: startFish,
        status: 'moving',
        supplyId: null,
        playZoneId: null,
        pathProgress: 0,
        speedBoostPercent: 0,
        finished: false,
        finishTime: null,
        routeLength: routeLen,
        visitedSupplies: new Set(),
        visitedPlayZones: new Set(),
        play: null,
      });
    }
  }

  tick(dt: number): SimSnapshot {
    if (this.finished) return this.snapshot();

    this.elapsedSec += dt;
    const cfg = this.map.config;

    for (const player of this.players) {
      const cat = this.cats.get(player.id);
      if (!cat || cat.finished) continue;

      if (cat.status === 'collecting' || cat.status === 'fighting') {
        continue;
      }

      if (cat.status === 'playing' && cat.play) {
        this.tickPlay(cat, dt, cfg.moveSpeedPx);
        continue;
      }

      const speed = cfg.moveSpeedPx * (1 + cat.speedBoostPercent / 100);
      cat.pathProgress = Math.min(cat.routeLength, cat.pathProgress + speed * dt);
      const pos = pointAtLength(player.route, cat.pathProgress);
      cat.x = pos.x;
      cat.y = pos.y;

      if (this.tryEnterSupply(cat, pos)) {
        continue;
      }

      if (this.tryStartPlay(cat, pos)) {
        continue;
      }

      if (
        cat.status === 'moving' &&
        (cat.pathProgress >= cat.routeLength - 0.5 ||
          dist(pos, this.map.elements.finish) <= cfg.finishRadius)
      ) {
        cat.finished = true;
        cat.status = 'finished';
        cat.finishTime = this.elapsedSec;
        cat.pathProgress = cat.routeLength;
        const end = this.map.elements.finish;
        cat.x = end.x;
        cat.y = end.y;
      }
    }

    this.tickSupplies(dt);
    this.tickPathCollisions();

    const allDone = [...this.cats.values()].every((c) => c.finished);
    if (allDone || this.elapsedSec >= cfg.maxGameDurationSec) {
      for (const cat of this.cats.values()) {
        if (!cat.finished) {
          cat.finishTime = this.elapsedSec;
        }
      }
      this.finished = true;
    }

    return this.snapshot();
  }

  private tryEnterSupply(cat: InternalCat, pos: Point): boolean {
    const cfg = this.map.config;
    for (const supply of this.supplies) {
      if (supply.remaining <= 0) continue;
      if (cat.visitedSupplies.has(supply.id)) continue;
      if (dist(pos, supply) > cfg.supplyRadius) continue;

      cat.status = 'collecting';
      cat.supplyId = supply.id;
      cat.visitedSupplies.add(supply.id);
      if (!supply.arrivalOrder.includes(cat.playerId)) {
        supply.arrivalOrder.push(cat.playerId);
      }
      return true;
    }
    return false;
  }

  private tryStartPlay(cat: InternalCat, pos: Point): boolean {
    const cfg = this.map.config;
    const playRadius = cfg.playRadius ?? 40;
    let best: DecorElement | null = null;
    let bestDist = Infinity;

    for (const d of this.map.elements.decors) {
      if (!isPlayZoneDecor(d.kind)) continue;
      if (cat.visitedPlayZones.has(d.id)) continue;
      const reach = Math.max(playRadius, ((d.w ?? 40) + (d.h ?? 40)) / 4);
      const dd = dist(pos, d);
      if (dd <= reach && dd < bestDist) {
        best = d;
        bestDist = dd;
      }
    }
    if (!best) return false;

    cat.visitedPlayZones.add(best.id);
    cat.status = 'playing';
    cat.playZoneId = best.id;
    cat.play = {
      zoneId: best.id,
      targetX: best.x,
      targetY: best.y,
      leaveX: cat.x,
      leaveY: cat.y,
      leaveProgress: cat.pathProgress,
      lingerLeft: playDurationSec(cat.fish),
      peakExtra: 0,
      phase: 'to',
    };
    this.updatePlayPeak(cat);
    return true;
  }

  private updatePlayPeak(cat: InternalCat) {
    if (!cat.play) return;
    const others = [...this.cats.values()].filter(
      (c) =>
        c.playerId !== cat.playerId &&
        !c.finished &&
        c.status === 'playing' &&
        c.playZoneId === cat.play!.zoneId
    ).length;
    cat.play.peakExtra = Math.max(cat.play.peakExtra, others);
  }

  private tickPlay(cat: InternalCat, dt: number, baseSpeed: number) {
    const play = cat.play!;
    this.updatePlayPeak(cat);
    const speed = baseSpeed * 1.15;

    if (play.phase === 'to') {
      const arrived = this.moveToward(cat, play.targetX, play.targetY, speed * dt);
      if (arrived) play.phase = 'linger';
      return;
    }

    if (play.phase === 'linger') {
      // simple idle bob handled client-side; keep near target
      cat.x = play.targetX + Math.sin(this.elapsedSec * 6) * 3;
      cat.y = play.targetY + Math.cos(this.elapsedSec * 5) * 2;
      play.lingerLeft -= dt;
      if (play.lingerLeft <= 0) play.phase = 'back';
      return;
    }

    // back to leave point on path
    const arrived = this.moveToward(cat, play.leaveX, play.leaveY, speed * dt);
    if (!arrived) return;

    cat.pathProgress = play.leaveProgress;
    cat.speedBoostPercent += play.peakExtra;
    cat.status = 'moving';
    cat.playZoneId = null;
    cat.play = null;
  }

  private moveToward(cat: InternalCat, tx: number, ty: number, step: number): boolean {
    const dx = tx - cat.x;
    const dy = ty - cat.y;
    const d = Math.hypot(dx, dy);
    if (d <= step || d < 0.5) {
      cat.x = tx;
      cat.y = ty;
      return true;
    }
    cat.x += (dx / d) * step;
    cat.y += (dy / d) * step;
    return false;
  }

  private tickSupplies(dt: number) {
    for (const supply of this.supplies) {
      const catsHere = [...this.cats.values()].filter(
        (c) =>
          (c.status === 'collecting' || c.status === 'fighting') &&
          c.supplyId === supply.id &&
          !c.finished
      );
      if (catsHere.length === 0) continue;

      // Keep arrival order in sync for late joiners
      for (const c of catsHere) {
        if (!supply.arrivalOrder.includes(c.playerId)) {
          supply.arrivalOrder.push(c.playerId);
        }
      }

      if (supply.remaining > 0) {
        for (const c of catsHere) c.status = 'collecting';

        supply.collectAcc += dt;
        while (supply.collectAcc >= 2 && supply.remaining > 0) {
          supply.collectAcc -= 2;
          const order = supply.arrivalOrder.filter((id) =>
            catsHere.some((c) => c.playerId === id)
          );
          if (order.length === 0) break;
          if (supply.nextIdx >= order.length) supply.nextIdx = 0;
          const pid = order[supply.nextIdx % order.length]!;
          supply.nextIdx = (supply.nextIdx + 1) % order.length;
          const cat = this.cats.get(pid);
          if (!cat || cat.finished) continue;
          supply.remaining -= 1;
          cat.fish += 1;
        }
      }

      if (supply.remaining <= 0) {
        this.resolveSupplyFight(supply, catsHere);
        for (const cat of catsHere) {
          cat.status = 'moving';
          cat.supplyId = null;
        }
        supply.arrivalOrder = [];
        supply.nextIdx = 0;
        supply.collectAcc = 0;
      }
    }
  }

  /** After bait is gone: big beats small in fish order, then leave together. */
  private resolveSupplyFight(supply: SupplyInternal, catsHere: InternalCat[]) {
    if (catsHere.length < 2) return;
    for (const c of catsHere) c.status = 'fighting';

    const sorted = [...catsHere].sort((a, b) => b.fish - a.fish);
    const cfg = this.map.config;
    for (let i = 0; i < sorted.length - 1; i++) {
      const strong = sorted[i]!;
      const weak = sorted[i + 1]!;
      if (strong.fish <= weak.fish) continue;
      const take = Math.floor(weak.fish * cfg.robPercent);
      const keep = Math.max(cfg.minFishAfterRob, weak.fish - take);
      const stolen = weak.fish - keep;
      if (stolen <= 0) continue;
      weak.fish -= stolen;
      strong.fish += stolen;
      const key = [strong.playerId, weak.playerId].sort().join(':');
      this.robCooldown.set(key, this.elapsedSec);
    }
    void supply;
  }

  /** Path encounters: body touch while both on mission (moving). */
  private tickPathCollisions() {
    const cfg = this.map.config;
    const radius = cfg.collisionRadius;
    const active = [...this.cats.values()].filter((c) => !c.finished && c.status === 'moving');
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i]!;
        const b = active[j]!;
        if (dist(a, b) > radius) continue;
        const key = [a.playerId, b.playerId].sort().join(':');
        const last = this.robCooldown.get(key) ?? -Infinity;
        if (this.elapsedSec - last < cfg.robCooldownSec) continue;

        let strong = a;
        let weak = b;
        if (b.fish > a.fish) {
          strong = b;
          weak = a;
        } else if (b.fish === a.fish) {
          continue;
        }

        const take = Math.floor(weak.fish * cfg.robPercent);
        const keep = Math.max(cfg.minFishAfterRob, weak.fish - take);
        const stolen = weak.fish - keep;
        if (stolen <= 0) continue;
        weak.fish -= stolen;
        strong.fish += stolen;
        this.robCooldown.set(key, this.elapsedSec);
      }
    }
  }

  private snapshot(): SimSnapshot {
    return {
      cats: [...this.cats.values()].map((c) => ({
        playerId: c.playerId,
        x: c.x,
        y: c.y,
        fish: c.fish,
        status: c.status,
        supplyId: c.supplyId,
        playZoneId: c.playZoneId,
        pathProgress: c.pathProgress,
        speedBoostPercent: c.speedBoostPercent,
        finished: c.finished,
        finishTime: c.finishTime,
      })),
      supplies: this.supplies.map((s) => ({
        id: s.id,
        x: s.x,
        y: s.y,
        remaining: s.remaining,
        capacity: s.capacity,
        supplyType: s.supplyType,
      })),
      elapsedSec: this.elapsedSec,
      finished: this.finished,
      leaderboard: this.buildLeaderboard(),
    };
  }

  private buildLeaderboard(): LeaderboardEntry[] {
    const entries = this.players.map((p) => {
      const cat = this.cats.get(p.id)!;
      return {
        playerId: p.id,
        nickname: p.nickname,
        heroId: p.heroId,
        color: p.color,
        fish: cat.fish,
        finishTime: cat.finishTime,
      };
    });
    entries.sort((a, b) => {
      if (b.fish !== a.fish) return b.fish - a.fish;
      const at = a.finishTime ?? Number.POSITIVE_INFINITY;
      const bt = b.finishTime ?? Number.POSITIVE_INFINITY;
      return at - bt;
    });
    const top = this.map.config.leaderboardSize;
    return entries.slice(0, top).map((e, i) => ({ rank: i + 1, ...e }));
  }
}
