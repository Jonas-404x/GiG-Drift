/* Flaches Licht auf welligem Boden: die Tiefe wird um einige Dezimeter zur Kamera gerückt, sonst schneidet jede Kuppe eine harte Kante hinein */
export const hover = (m, metres) => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n  gl_Position.z += projectionMatrix[3][2] * ${metres.toFixed(2)} / max(-mvPosition.z, 2.0);`);
  };
  m.customProgramCacheKey = () => "hover" + metres;
  return m;
};
