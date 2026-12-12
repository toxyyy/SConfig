/** The git commit this build was made from, or "" outside a checkout. */
declare const __BUILD_COMMIT__: string;
declare const __BUILD_DATE__: string;
declare module "*.md?raw" {
  const text: string;
  export default text;
}
declare module "*.png" {
  const src: string;
  export default src;
}
