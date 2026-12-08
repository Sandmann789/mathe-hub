export function parseHex(hex) {
    const value = parseInt(hex.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }
  
  export function mix(from, to, amount) {
    return from.map((channel, index) => channel + (to[index] - channel) * amount);
  }
  
  export function shade(color, amount) {
    return amount >= 0 ? mix(color, [255, 255, 255], amount) : mix(color, [0, 0, 0], -amount);
  }
  
  export function css(color, alpha = 1) {
    const [red, green, blue] = color.map(Math.round);
    return alpha >= 1 ? `rgb(${red},${green},${blue})` : `rgba(${red},${green},${blue},${alpha})`;
  }