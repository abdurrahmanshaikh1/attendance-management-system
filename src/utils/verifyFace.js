export const verifyFace = async (faceImage, storedEncoding) => {
  try {
    const response = await fetch("http://localhost:5001/match-face", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ faceImage, storedEncoding })
    });
    return await response.json();
    // returns { isMatched: true/false, confidence: 0.0-1.0 }
  } catch {
    throw new Error("Face service unavailable");
  }
};