"use strict";

const keyboardRows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const nearbyKeys = new Map(keyboardRows.flatMap((row,y)=>[...row].map((letter,x)=>[
  letter, keyboardRows.slice(Math.max(0,y-1),y+2).flatMap(neighbor=>[...neighbor.slice(Math.max(0,x-1),x+2)])
    .filter(candidate=>candidate!==letter)
])));

module.exports = {nearbyKeys};
