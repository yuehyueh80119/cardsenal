// Re-export the native module. On web, it will be resolved to CardOcrModule.web.ts
// and on native platforms to CardOcrModule.ts
export { default } from './src/CardOcrModule';
export * from './src/CardOcr.types';
