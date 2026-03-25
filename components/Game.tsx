"use client";

import { useRef, useEffect, useState, useCallback } from "react";
import { GameEngine, GameState } from "@/lib/game-engine";
import { getTier } from "@/lib/tiers";

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [scale, setScale] = useState(1);

  const updateScale = useCallback(() => {
    if (!containerRef.current) return;
    const containerWidth = containerRef.current.clientWidth;
    const containerHeight = containerRef.current.clientHeight;
    const gameWidth = 390;
    const gameHeight = 700;
    const scaleX = containerWidth / gameWidth;
    const scaleY = containerHeight / gameHeight;
    setScale(Math.min(scaleX, scaleY, 1.2));
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;

    const engine = new GameEngine(canvasRef.current, (state) => {
      setGameState(state);
    });
    engineRef.current = engine;
    engine.start();

    updateScale();
    window.addEventListener("resize", updateScale);

    return () => {
      engine.destroy();
      window.removeEventListener("resize", updateScale);
    };
  }, [updateScale]);

  const getCanvasPos = useCallback((clientX: number, clientY: number) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (clientX - rect.left) * (canvasRef.current.width / rect.width);
    const y = (clientY - rect.top) * (canvasRef.current.height / rect.height);
    return { x, y };
  }, []);

  // Touch handlers
  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      e.preventDefault();
      const engine = engineRef.current;
      if (!engine) return;

      const touch = e.touches[0];
      const { x, y } = getCanvasPos(touch.clientX, touch.clientY);

      if (engine.state.gameOver) {
        engine.handleGameOverClick(x, y);
        return;
      }

      engine.setDropX(x);
      engine.setDragging(true);
    },
    [getCanvasPos],
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      e.preventDefault();
      const engine = engineRef.current;
      if (!engine || engine.state.gameOver) return;

      const touch = e.touches[0];
      const { x } = getCanvasPos(touch.clientX, touch.clientY);
      engine.setDropX(x);
    },
    [getCanvasPos],
  );

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    const engine = engineRef.current;
    if (!engine || engine.state.gameOver) return;

    engine.setDragging(false);
    engine.drop();
  }, []);

  // Mouse handlers (for desktop)
  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const engine = engineRef.current;
      if (!engine || engine.state.gameOver) return;
      const { x } = getCanvasPos(e.clientX, e.clientY);
      engine.setDropX(x);
    },
    [getCanvasPos],
  );

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      const { x, y } = getCanvasPos(e.clientX, e.clientY);

      if (engine.state.gameOver) {
        engine.handleGameOverClick(x, y);
        return;
      }

      engine.drop();
    },
    [getCanvasPos],
  );

  const currentTier = gameState ? getTier(gameState.currentTier) : null;
  const nextTier = gameState ? getTier(gameState.nextTier) : null;

  return (
    <div
      ref={containerRef}
      className="flex flex-col items-center justify-center w-full h-full bg-black select-none overflow-hidden"
    >
      {/* HUD */}
      <div
        className="w-full flex items-center justify-between px-3 py-2 text-white"
        style={{ maxWidth: 390 * scale }}
      >
        <div className="flex flex-col items-start">
          <span className="text-xs opacity-50">SCORE</span>
          <span className="text-xl font-bold tabular-nums">
            {(gameState?.score ?? 0).toLocaleString()}
          </span>
        </div>

        {gameState && gameState.combo > 1 && (
          <div className="text-center animate-pulse">
            <span className="text-lg font-bold text-yellow-400">
              x{gameState.combo} COMBO
            </span>
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="flex flex-col items-center">
            <span className="text-xs opacity-50">NEXT</span>
            <span className="text-2xl">{nextTier?.emoji}</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-xs opacity-50">BEST</span>
            <span className="text-sm tabular-nums opacity-70">
              {(gameState?.bestScore ?? 0).toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Game Canvas */}
      <canvas
        ref={canvasRef}
        className="block cursor-crosshair"
        style={{
          width: 390 * scale,
          height: 700 * scale,
          touchAction: "none",
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseMove={handleMouseMove}
        onClick={handleClick}
      />

      {/* Tier Legend */}
      {gameState && gameState.highestTierReached > 1 && (
        <div
          className="mt-1 px-2 py-1 text-center"
          style={{ maxWidth: 390 * scale }}
        >
          <span className="text-xs text-white opacity-40">
            最大到達: {getTier(gameState.highestTierReached).emoji}{" "}
            {getTier(gameState.highestTierReached).name}
          </span>
        </div>
      )}
    </div>
  );
}
