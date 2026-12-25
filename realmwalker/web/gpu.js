// Can this browser draw WebGPU games?
// Returns "" when all is well, otherwise a user-facing message explaining what to check.
export async function gpuProblem() {
  if (!navigator.gpu) {
    return "This browser does not support WebGPU, which the Susuki build needs. Try a current Chrome, Edge, Safari, or Firefox with WebGPU enabled.";
  }
  let adapter = null;
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  } catch (e) {
    console.warn(e);
  }
  if (adapter) return "";
  const agent = navigator.userAgent;
  const start = "This browser has WebGPU but offers no graphics adapter for it. ";
  if (/Linux/.test(agent) && !/Android/.test(agent) && /Chrome\//.test(agent)) {
    return start + "On Linux Chrome, try enabling chrome://flags/#enable-unsafe-webgpu and chrome://flags/#enable-vulkan, then restart.";
  }
  return start + "Check that hardware acceleration is enabled and your graphics driver is up to date, then restart.";
}
