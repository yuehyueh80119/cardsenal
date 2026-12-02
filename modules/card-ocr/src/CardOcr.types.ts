export type RecognizedLine = {
  text: string;
  /** top edge as a 0..1 fraction of the upright image height */
  top: number;
  /** left edge as a 0..1 fraction of the upright image width */
  left: number;
  /** line height as a 0..1 fraction of the image height */
  height: number;
};
