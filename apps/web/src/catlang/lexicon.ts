import type { CatEmotion, CatSound, WaveShape } from './types';

export interface TokenDef {
  id: string;
  label: string;
  gloss: string;
  partial: string;
  related: string;
  relatedId: string;
  keywords: string[];
  shape: WaveShape;
  range: string;
}

export interface EmotionParams {
  id: CatEmotion;
  label: string;
  amplitude: number;
  frequency: number;
  baseline: number;
  tone: string;
}

export interface SpeakerProfile {
  id: string;
  name: string;
  blurb: string;
  freqMul: number;
  phaseOffset: number;
  pauseMul: number;
  baselineBias: number;
  durationMul: number;
  soundBias: Record<CatSound, number>;
}

export const SOUND_LABEL: Record<CatSound, string> = {
  meow: '喵',
  meowMeow: '喵喵',
  miaoWu: '喵呜',
  purr: '呼噜',
};

export const TOKEN_DEFS: TokenDef[] = [
  { id: 'SELF', label: '自己', gloss: '本喵', partial: '本喵', related: '我', relatedId: 'YOU', keywords: ['本喵', '本猫', '咱', '我'], shape: 'peak', range: '说话者自身' },
  { id: 'YOU', label: '对方', gloss: '你', partial: '你', related: '那边', relatedId: 'OWNER', keywords: ['你们', '您', '你'], shape: 'peak', range: '对话对象' },
  { id: 'OTHER', label: '第三者', gloss: '那只猫', partial: '那只', related: '别人', relatedId: 'YOU', keywords: ['那只', '他们', '他', '她', '它'], shape: 'peak', range: '不在场的对象' },
  { id: 'OWNER', label: '铲屎官', gloss: '铲屎官', partial: '主人', related: '你', relatedId: 'YOU', keywords: ['铲屎官', '铲屎', '主人'], shape: 'peak', range: '人类饲主' },
  { id: 'HUNGER', label: '饥饿', gloss: '饿了', partial: '饿', related: '想吃', relatedId: 'FOOD', keywords: ['饥饿', '好饿', '饿'], shape: 'trough', range: '生理缺失、想进食' },
  { id: 'FOOD', label: '食物', gloss: '吃东西', partial: '吃', related: '鱼', relatedId: 'FISH', keywords: ['罐头', '零食', '吃饭', '吃的', '食物', '吃'], shape: 'peak', range: '可食用之物' },
  { id: 'FISH', label: '鱼', gloss: '鱼', partial: '鱼', related: '吃的', relatedId: 'FOOD', keywords: ['鱼干', '小鱼', '鱼'], shape: 'peak', range: '鱼及鱼干' },
  { id: 'CURRENT_STATE', label: '当前状态', gloss: '正是如此', partial: '了', related: '现在', relatedId: 'ATTENTION', keywords: ['正在', '现在', '着', '了'], shape: 'fall', range: '此刻的状态或完成' },
  { id: 'WANT', label: '想要', gloss: '想要', partial: '想', related: '喜欢', relatedId: 'LIKE', keywords: ['想要', '想', '求', '要'], shape: 'rise', range: '请求、欲望' },
  { id: 'LIKE', label: '喜欢', gloss: '喜欢', partial: '喜欢', related: '贴贴', relatedId: 'AFFECTION', keywords: ['喜欢', '爱', '开心', '高兴'], shape: 'peak', range: '正向评价' },
  { id: 'DISLIKE', label: '讨厌', gloss: '讨厌', partial: '讨厌', related: '走开', relatedId: 'THREAT', keywords: ['讨厌', '烦人', '烦', '滚'], shape: 'trough', range: '排斥、不悦' },
  { id: 'SLEEP', label: '睡眠', gloss: '睡觉', partial: '睡', related: '困', relatedId: 'TIRED', keywords: ['睡觉', '睡着', '困了', '睡', '困'], shape: 'decay', range: '休息与入睡' },
  { id: 'PLAY', label: '玩耍', gloss: '玩耍', partial: '玩', related: '过来', relatedId: 'COME', keywords: ['游戏', '玩耍', '玩'], shape: 'doublePeak', range: '嬉戏邀请' },
  { id: 'AFFECTION', label: '亲昵', gloss: '贴贴', partial: '摸摸', related: '喜欢', relatedId: 'LIKE', keywords: ['贴贴', '摸摸', '亲亲', '抱抱', '抱'], shape: 'rise', range: '身体亲近' },
  { id: 'THREAT', label: '警告', gloss: '咬你', partial: '咬', related: '讨厌', relatedId: 'DISLIKE', keywords: ['咬你', '咬', '打你', '抓', '哼'], shape: 'peak', range: '威吓但未必真打' },
  { id: 'QUESTION', label: '疑问', gloss: '吗', partial: '？', related: '怎么了', relatedId: 'ATTENTION', keywords: ['为什么', '怎么了', '怎么', '什么', '吗', '呢', '？', '?'], shape: 'endRise', range: '询问、不确定' },
  { id: 'NEGATION', label: '否定', gloss: '不', partial: '不', related: '别', relatedId: 'DISLIKE', keywords: ['不可以', '不要', '不许', '没有', '没', '别', '不'], shape: 'trough', range: '拒绝或否认' },
  { id: 'LOCATION', label: '位置', gloss: '这里', partial: '这', related: '家', relatedId: 'HOME', keywords: ['这里', '那里', '这边', '那边', '这儿', '那儿'], shape: 'peak', range: '空间指示' },
  { id: 'COME', label: '过来', gloss: '过来', partial: '来', related: '走', relatedId: 'GO', keywords: ['过来', '来嘛', '来'], shape: 'rise', range: '靠近说话者' },
  { id: 'GO', label: '离开', gloss: '走开', partial: '走', related: '来', relatedId: 'COME', keywords: ['走开', '离开', '出去', '去', '走'], shape: 'fall', range: '远离或出发' },
  { id: 'HOME', label: '家', gloss: '回家', partial: '家', related: '这里', relatedId: 'LOCATION', keywords: ['回家', '猫窝', '回窝', '家', '窝'], shape: 'peak', range: '巢穴与归属' },
  { id: 'WATER', label: '水', gloss: '喝水', partial: '水', related: '冷', relatedId: 'COLD', keywords: ['喝水', '水'], shape: 'trough', range: '饮水' },
  { id: 'MANY', label: '很多', gloss: '很多', partial: '很', related: '好', relatedId: 'GOOD', keywords: ['好多', '很多', '非常', '超级', '太'], shape: 'doublePeak', range: '强调程度或数量' },
  { id: 'ATTENTION', label: '注意', gloss: '看这边', partial: '喂', related: '你', relatedId: 'YOU', keywords: ['看着', '喂', '看', '听'], shape: 'peak', range: '引起注意' },
  { id: 'GREETING', label: '招呼', gloss: '你好', partial: '嗨', related: '本喵', relatedId: 'SELF', keywords: ['早上好', '晚上好', '你好', '哈喽', '嗨'], shape: 'rise', range: '见面寒暄' },
  { id: 'TIRED', label: '疲惫', gloss: '好累', partial: '累', related: '睡', relatedId: 'SLEEP', keywords: ['疲惫', '好累', '累'], shape: 'decay', range: '精力不足' },
  { id: 'COLD', label: '寒冷', gloss: '好冷', partial: '冷', related: '水', relatedId: 'WATER', keywords: ['好冷', '冷'], shape: 'trough', range: '温度偏低' },
  { id: 'WARM', label: '温暖', gloss: '暖和', partial: '暖', related: '家', relatedId: 'HOME', keywords: ['暖和', '好暖', '暖', '热'], shape: 'peak', range: '温度偏高或舒适' },
  { id: 'GOOD', label: '好', gloss: '很好', partial: '好', related: '喜欢', relatedId: 'LIKE', keywords: ['真棒', '好棒', '乖', '棒'], shape: 'peak', range: '称赞' },
  { id: 'BAD', label: '坏', gloss: '糟糕', partial: '糟', related: '讨厌', relatedId: 'DISLIKE', keywords: ['糟糕', '不好', '坏'], shape: 'trough', range: '负面评价' },
];

export const TOKEN_BY_ID = Object.fromEntries(TOKEN_DEFS.map((t) => [t.id, t]));

export const EMOTION_PARAMS: EmotionParams[] = [
  { id: 'neutral', label: '平静', amplitude: 0.6, frequency: 0.8, baseline: 0, tone: '圆滑、舒展' },
  { id: 'happy', label: '开心', amplitude: 0.9, frequency: 1.1, baseline: 0.2, tone: '轻快、整体偏高' },
  { id: 'angry', label: '生气', amplitude: 1.2, frequency: 1.5, baseline: 0.1, tone: '密集、强烈但仍平滑' },
  { id: 'sad', label: '悲伤', amplitude: 0.5, frequency: 0.6, baseline: -0.3, tone: '低沉、缓慢下落' },
  { id: 'afraid', label: '害怕', amplitude: 0.7, frequency: 1.8, baseline: 0.3, tone: '频率较高、轻微颤动' },
  { id: 'question', label: '疑问', amplitude: 0.7, frequency: 0.9, baseline: 0, tone: '最后一个波峰上扬' },
];

export const EMOTION_BY_ID = Object.fromEntries(EMOTION_PARAMS.map((e) => [e.id, e]));

export const SPEAKER_PROFILES: SpeakerProfile[] = [
  {
    id: 'orange-cat',
    name: '橘猫',
    blurb: '普通口音，节奏匀称，常用「喵 / 喵喵」。',
    freqMul: 1,
    phaseOffset: 0,
    pauseMul: 1,
    baselineBias: 0,
    durationMul: 1,
    soundBias: { meow: 0.5, meowMeow: 0.36, miaoWu: 0.11, purr: 0.03 },
  },
  {
    id: 'black-cat',
    name: '黑猫',
    blurb: '口音更拖、更低，停顿偏长，常用「喵呜」。',
    freqMul: 0.82,
    phaseOffset: 0.62,
    pauseMul: 1.38,
    baselineBias: -0.1,
    durationMul: 1.12,
    soundBias: { meow: 0.2, meowMeow: 0.18, miaoWu: 0.58, purr: 0.04 },
  },
];

export const SPEAKER_BY_ID = Object.fromEntries(SPEAKER_PROFILES.map((s) => [s.id, s]));

export const PHRASES: { pattern: string; tokens: string[] }[] = [
  { pattern: '本喵饿了', tokens: ['SELF', 'HUNGER', 'CURRENT_STATE'] },
  { pattern: '我饿了', tokens: ['SELF', 'HUNGER', 'CURRENT_STATE'] },
  { pattern: '好饿了', tokens: ['HUNGER', 'CURRENT_STATE'] },
  { pattern: '想吃饭', tokens: ['WANT', 'FOOD'] },
  { pattern: '要吃饭', tokens: ['WANT', 'FOOD'] },
  { pattern: '想睡觉', tokens: ['WANT', 'SLEEP'] },
  { pattern: '想回家', tokens: ['WANT', 'HOME'] },
  { pattern: '一起玩', tokens: ['COME', 'PLAY'] },
  { pattern: '来玩', tokens: ['COME', 'PLAY'] },
  { pattern: '去玩', tokens: ['GO', 'PLAY'] },
  { pattern: '喜欢你', tokens: ['LIKE', 'YOU'] },
  { pattern: '爱你', tokens: ['LIKE', 'YOU'] },
  { pattern: '讨厌你', tokens: ['DISLIKE', 'YOU'] },
  { pattern: '过来', tokens: ['COME'] },
  { pattern: '走开', tokens: ['GO'] },
  { pattern: '我的鱼', tokens: ['SELF', 'FISH'] },
  { pattern: '本喵的鱼', tokens: ['SELF', 'FISH'] },
  { pattern: '怎么了', tokens: ['QUESTION', 'CURRENT_STATE'] },
  { pattern: '好困了', tokens: ['SLEEP', 'CURRENT_STATE'] },
  { pattern: '好累了', tokens: ['TIRED', 'CURRENT_STATE'] },
  { pattern: '不许碰', tokens: ['NEGATION', 'THREAT'] },
  { pattern: '不要碰', tokens: ['NEGATION', 'THREAT'] },
];

export const SKIP_CHARS = new Set(
  ' \t\n\r，,。.!！、；;：:…—-~～“”"\'（）()【】[]「」『』'.split(''),
);

export const INTENSITY_MARKS = new Set(['很', '好', '太', '超', '！', '!']);
