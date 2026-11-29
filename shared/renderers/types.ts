export const BLOCK_TYPES = [
  'Idea',
  'Explain',
  'Diagram',
  'Commands',
  'Example',
  'Warning',
  'Question',
  'Recap',
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

export interface Block {
  id: string;
  type: BlockType;
  title?: string;
  body: string;
  file: string;
}

export interface Objective {
  id: string;
  description: string;
}

export interface Lesson {
  folder: string;
  title: string;
  declaredBlockIds: string[];
  blockIdsOnDisk: string[];
  blocks: Block[];
  objectives: Objective[];
  intro?: string;
}

export interface Course {
  id: string;
  lessons: Lesson[];
}

export interface ContentManifest {
  courses: Course[];
}
