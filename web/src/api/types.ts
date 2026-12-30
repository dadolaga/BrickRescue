export type SetStatus = 'to_sort' | 'built';
export type PieceKind = 'normal' | 'spare' | 'minifig' | 'sticker';

export interface SetSummary {
  id: number;
  setNum: string;
  name: string;
  year: number;
  imageUrl: string | null;
  status: SetStatus;
  /** Never shown: it only keeps the sets in order. Empty when built. */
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
  type: OperationType | null;
  personId: number | null;
  undoneOperationId: string | null;
  removedSetId: number | null;
  /** `quantity` is what has moved, `found` what there is now. */
  pieces: (PieceRef & { setId: number; quantity: number; found: number })[];
  sets: SetSummary[];
  /** What has entered the tray, or left it when negative. */
  tray: { partNum: string; colorId: number; quantity: number }[];
  /** The moved pieces, across all the sets. */
  parts: PartState[];
  actions: SetAction[];
  log: LogEntry | null;
}

/** `place`: from the hand to the containers. `find`: into the tray. `store`: from the tray to the containers. `correct`: the tray had another quantity. `transfer`: from a container, or "In più", to a set. `dismantle`: a built set taken apart. */
export type OperationType = 'count' | 'undo' | 'place' | 'find' | 'store' | 'correct' | 'transfer' | 'dismantle';

/** A piece across all the sets to be sorted. */
export interface PartState {
  partNum: string;
  colorId: number;
  /** Normal pieces the sets still need, those in the tray included. */
  missing: number;
  spares: number;
  minifigs: number;
  tray: number;
}

export interface Part extends PartState {
  name: string;
  category: string;
  imageUrl: string | null;
  /** Of the last change applied by the browser. */
  revision?: number;
}

/** `similar`: colors easily mixed up with this one, closest first. */
export interface PartColor extends Color { similar: number[] }

export interface PartList { revision: number; pieces: Part[]; colors: PartColor[] }

/** Without a set it is "In più". */
export interface Allocation { place: 'bin' | 'extra'; setId: number | null; kind: PieceKind; quantity: number }

export interface Suggestion {
  quantity: number;
  allocations: Allocation[];
  /** Pieces that may belong to a minifigure: the person picks one of the choices, or "In più". */
  toChoose: number;
  choices: { setId: number; quantity: number }[];
}

/** The refusal when someone else has just taken the place. */
export interface PlaceTaken { takenBy: number | null; takenSetId: number; newAllocations: Suggestion }

export interface TrayItem {
  partNum: string;
  name: string;
  colorId: number;
  colorName: string;
  imageUrl: string | null;
  quantity: number;
  /** Grows every time someone finds more of them. */
  lastArrival: number;
  foundBy: number | null;
  where: Suggestion;
}

/** Something done by sorting, searching or with the tray. */
export interface LogEntry {
  id: string;
  type: OperationType;
  personId: number | null;
  createdAt: string;
  moves: { partNum: string; name: string; colorId: number; colorName: string; place: 'tray' | 'bin' | 'extra'; setId: number | null; quantity: number }[];
}

export interface SetAction extends PieceRef {
  /** Of the operation: the same one can have several pieces. */
  id: string;
  /** Empty for the list of all the sets. */
  setId: number | null;
  /** Empty for what was done before people had names. */
  personId: number | null;
  quantity: number;
  createdAt: string;
}

export interface Person { id: number; name: string }

/** A page open on some device. A piece without a set is in the list of all the sets. `holds`: nobody else can select that piece. */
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
}

/** A piece that may be the one in the photo. `inSets`: a set to be sorted uses it, in some color. */
export interface ProposedPart { partNum: string; name: string; imageUrl: string | null; inSets: boolean }

/** `variants`: more than one when they are almost identical. `unknown`: codes with no piece in the catalog. */
export interface Recognition {
  proposals: { variants: ProposedPart[] }[];
  unknown: { code: string; name: string; imageUrl: string | null }[];
}

export interface MissingSet { setId: number; missing: number }

/** Where else a piece is. Without a set it is "In più". A built set must be taken apart first. */
export interface MissingSource { setId: number | null; built: boolean; normal: number; spare: number; minifig: number }

export interface MissingPiece {
  partNum: string;
  name: string;
  colorId: number;
  colorName: string;
  imageUrl: string | null;
  /** Empty when there is no BrickLink code. */
  bricklinkId: string | null;
  /** Normal pieces to get, without those in the tray. */
  missing: number;
  tray: number;
  /** The sets that need it, the first to get it first. */
  targets: MissingSet[];
  sources: MissingSource[];
}

export interface MissingList { sets: MissingSet[]; pieces: MissingPiece[]; tray: number; bricklinkFiles: number }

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
