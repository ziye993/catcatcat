/** Built-in launch cast. Custom atlas characters keep their own IDs and artwork. */
export const STORYBOOK_CATS = [
  { id: 'orange', name: '橘喵~', breed: '中华田园橘猫', talent: '极速冲刺 ⚡️' },
  { id: 'black', name: '黑喵~', breed: '黑猫', talent: '灵巧夜行' },
  { id: 'siamese', name: '暹罗喵~', breed: '暹罗猫', talent: '轻盈步伐' },
  { id: 'white', name: '白喵~', breed: '长毛白猫', talent: '温柔陪伴' },
  { id: 'gray', name: '灰喵~', breed: '俄罗斯蓝猫', talent: '沉稳前行' },
  { id: 'calico', name: '三花喵~', breed: '三花猫', talent: '顽皮好奇' },
].map((cat, index) => ({
  ...cat,
  avatar: `/assets/cats/${cat.id}/storybook-v1/portrait.webp`,
  card: `/assets/cats/${cat.id}/storybook-v1/card.webp`,
  // Artwork rollout does not introduce new gameplay balance.
  speed: 8,
  agility: 6,
  stamina: 7,
  luck: 5,
  sortOrder: index + 1,
}));

export function findStorybookCat(id: string | null | undefined) {
  return STORYBOOK_CATS.find((cat) => cat.id === id);
}
