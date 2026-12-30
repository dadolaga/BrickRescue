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
  /** The higher one is the more recent. */
  revision: number;
}

export type SetExtras = Pick<SetSummary, 'hasInstructions' | 'hasStickers' | 'hasBox'>;

export interface PieceRef { partNum: string; colorId: number; kind: PieceKind }

/** The answer to a change, and what the other devices receive about it. */
export interface Change {
  revision: number;
  operationId: string | null;
  personId: number | null;
  action: SetAction | null;
  undoneOperationId: string | null;
  removedSetId: number | null;
  /** `quantity` is what has moved, `found` what there is now. */
  pieces: (PieceRef & { setId: number; quantity: number; found: number })[];
  sets: SetSummary[];
}

export interface SetAction extends PieceRef {
  id: string;
  setId: number;
  /** Empty for what was done before people had names. */
  personId: number | null;
  quantity: number;
  createdAt: string;
}

export interface Person { id: number; name: string }

/** A page open on some device. `holds`: nobody else can select that piece. */
export interface OnlinePerson { pageId: string; personId: number; setId: number | null; piece: PieceRef | null; holds: boolean }

/** "Lo cerco io". */
export interface Claim { id: number; personId: number; setId: number | null; partNum: string; colorId: number }

export interface Piece {
  partNum: string;
  name: string;
  category: string;
  colorId: number;
  kind: PieceKind;
  quantity: number;
  found: number;
  imageUrl: string | null;
  /** Of the last change applied by the browser. */
  revision?: number;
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
  /** Revision of the numbers when they were loaded. */
  loadedRevision?: number;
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
