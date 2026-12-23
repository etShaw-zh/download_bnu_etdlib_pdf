// Gentle neutral-gray filtering; colored pixels are preserved.
// This also lightens genuine gray content, so users can disable it.
globalThis.CrowWatermark = {
  filterPixels(data) {
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) > 30) continue;
      const value = Math.round((r + g + b) / 3);
      const mapped = value >= 210 ? 255 : value <= 90 ? value : Math.round(90 + (value - 90) * 165 / 120);
      data[i] = data[i + 1] = data[i + 2] = mapped;
    }
  }
};
