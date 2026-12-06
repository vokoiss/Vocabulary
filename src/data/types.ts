export type Alias = {
  start: number;
  count: number;
  forms: string[];
};

export type VocabItem = {
  id: string;
  phrase: string;
  gloss: string;
  english: string;
  chinese: string;
  words: string[];
  aliases?: Alias[];
};

export type Unit = {
  id: string;
  index: number;
  titleZh: string;
  titleEn: string;
  items: VocabItem[];
};
