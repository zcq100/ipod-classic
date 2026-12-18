// 外壳尺寸与 LCD 规格来自 Apple；圆角、窗框和转盘位置从官方正视图估算。
export const deviceDimensions = Object.freeze({
  width: 61.8, height: 103.5, depth: 10.5, cornerRadius: 6.5,
  lcdWidth: 50.8, lcdHeight: 38.1, lcdTop: 5.45, lcdBezel: 1, lcdCorner: .65,
  wheelDiameter: 38, wheelTop: 54, centerDiameter: 13.7,
});
export const cameraDistance = 240;
export const faceDepth = deviceDimensions.depth / 2;

export const wheelRecess = .23;
