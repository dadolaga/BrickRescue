export type SetStatus = 'to_sort' | 'built';
export type PieceKind = 'normal' | 'spare' | 'minifig' | 'sticker';

export interface SetSummary {
  id: number;
  setNum: string;
  name: string;
  year: number;
  imageUrl: string | null;
  status: SetStatus;
  binNumber: number | null;
  /** Normal pieces, the ones that count. */
  expected: number;
  /** Normal pieces in the container. */
  found: number;
  /** All the pieces in the container, spares included. */
  binPieces: number;
  hasInstructions: boolean;
  hasStickers: boolean;
  hasBox: boolean;
}

export type SetExtras = Pick<SetSummary, 'hasInstructions' | 'hasStickers' | 'hasBox'>;

export interface OperationResponse {
  operationId: string | null;
  pieces: { setId: number; partNum: string; colorId: number; kind: PieceKind; quantity: number; found: number }[];
  sets: SetSummary[];
}

export interface Piece {
  partNum: string;
  name: string;
  category: string;
  colorId: number;
  kind: PieceKind;
  quantity: number;
  found: number;
  imageUrl: string | null;
}

export interface Color {
  id: number;
  name: string;
  rgb: string;
  isTrans: boolean;
}

export interface SetDetails {
  set: SetSummary;
  minifigs: number;
  pieces: Piece[];
  colors: Color[];
}

export interface SetPreview {
  setNum: string;
  name: string;
  year: number;
  imageUrl: string | null;
  expected: number;
  spares: number;
  minifigs: number;
  stickers: number;
  ownedCopies: number;
}

export interface SetPreviewResponse {
  sets: SetPreview[];
  nextBinNumber: number;
}

export interface ImportState {
  running: boolean;
  step: 'downloading' | 'reading' | 'saving' | null;
  percent: number;
  error: 'download' | 'format' | 'save' | null;
}

export interface Status {
  startedAt: string;
  database: boolean;
  catalog: { importedAt: string; sets: number; parts: number } | null;
  ownedSets: number;
  import: ImportState;
}
