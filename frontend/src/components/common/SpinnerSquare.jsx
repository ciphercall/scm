import React from "react";

const squares = Array.from({ length: 10 }, (_, i) => i + 1);

export default function SpinnerSquare() {
  return (
    <div className="flex items-center justify-center">
      <div className="flex h-6 w-[220px] items-end gap-1">
        {squares.map((square) => (
          <div
            key={square}
            // className="w-4 rounded-md bg-gradient-to-t from-pink-500 via-purple-400 to-blue-300"
            // className="w-4 rounded-md bg-gradient-to-t from-orange-500 to-pink-300"
            // className="w-4 rounded-md bg-gradient-to-t from-yellow-400 to-yellow-200"
            // className="w-4 rounded-md bg-gradient-to-t from-yellow-500 to-amber-200"
            // className="w-4 rounded-md bg-gradient-to-t from-red-400 to-pink-300"
            className="w-4 rounded-md bg-gradient-to-t from-red-500 to-orange-300"
            // className="w-4 rounded-md bg-gradient-to-t from-pink-500 to-rose-300"
            // className="w-4 rounded-md bg-gradient-to-t from-pink-300 to-white"
            // className="w-4 rounded-md bg-gradient-to-t from-amber-400 to-orange-200"
            style={{
              height: "1.5rem", // h-10
              animation: "equalizer 1s ease-in-out infinite",
              animationDelay: `${square * 0.1}s`,
            }}
          ></div>
        ))}
      </div>

      <style >{`
        @keyframes equalizer {
          0%,
          100% {
            transform: scaleY(0.3);
          }
          50% {
            transform: scaleY(1);
          }
        }
      `}</style>
    </div>
  );
}
