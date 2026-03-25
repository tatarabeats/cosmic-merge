import Matter from "matter-js";
import { TIERS, getTier, MAX_TIER, MAX_SPAWN_TIER, TierDef } from "./tiers";
import { EffectsManager } from "./effects";
import {
  playMergeSound,
  playDropSound,
  playGameOverSound,
  playComboSound,
} from "./audio";

const GAME_WIDTH = 390;
const GAME_HEIGHT = 700;
const WALL_THICKNESS = 20;
const DROP_ZONE_Y = 80;
const DANGER_LINE_Y = 120;
const DANGER_TIME_LIMIT = 2000; // ms above danger line before game over

export interface GameState {
  score: number;
  bestScore: number;
  gameOver: boolean;
  currentTier: number;
  nextTier: number;
  highestTierReached: number;
  combo: number;
  comboTimer: number;
}

export class GameEngine {
  engine: Matter.Engine;
  world: Matter.World;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  effects: EffectsManager;
  state: GameState;

  private bodies: Map<number, number> = new Map(); // body.id -> tier
  private dropX: number = GAME_WIDTH / 2;
  private canDrop: boolean = true;
  private dropCooldown: number = 0;
  private animFrame: number = 0;
  private lastTime: number = 0;
  private merging: Set<number> = new Set(); // body ids being merged
  private dangerTimers: Map<number, number> = new Map(); // body.id -> time above danger line
  private rainbowHue: number = 0;
  private isDragging: boolean = false;
  private onStateChange: ((state: GameState) => void) | null = null;
  private destroyed: boolean = false;

  constructor(
    canvas: HTMLCanvasElement,
    onStateChange?: (state: GameState) => void,
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.effects = new EffectsManager();
    this.onStateChange = onStateChange || null;

    // Setup canvas size
    canvas.width = GAME_WIDTH;
    canvas.height = GAME_HEIGHT;

    // Create engine
    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: 1.5, scale: 0.001 },
    });
    this.world = this.engine.world;

    // Create walls
    const wallOptions = {
      isStatic: true,
      friction: 0.3,
      restitution: 0.1,
    } as const;

    // Floor
    Matter.Composite.add(this.world, [
      Matter.Bodies.rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT + WALL_THICKNESS / 2,
        GAME_WIDTH + WALL_THICKNESS * 2,
        WALL_THICKNESS,
        wallOptions,
      ),
      // Left wall
      Matter.Bodies.rectangle(
        -WALL_THICKNESS / 2,
        GAME_HEIGHT / 2,
        WALL_THICKNESS,
        GAME_HEIGHT * 2,
        wallOptions,
      ),
      // Right wall
      Matter.Bodies.rectangle(
        GAME_WIDTH + WALL_THICKNESS / 2,
        GAME_HEIGHT / 2,
        WALL_THICKNESS,
        GAME_HEIGHT * 2,
        wallOptions,
      ),
    ]);

    // Setup collision handling
    Matter.Events.on(this.engine, "collisionStart", (event) => {
      this.handleCollisions(event);
    });

    // Init state
    const bestScore =
      typeof window !== "undefined"
        ? parseInt(localStorage.getItem("cosmic-merge-best") || "0", 10)
        : 0;

    this.state = {
      score: 0,
      bestScore,
      gameOver: false,
      currentTier: this.randomSpawnTier(),
      nextTier: this.randomSpawnTier(),
      highestTierReached: 1,
      combo: 0,
      comboTimer: 0,
    };

    this.emitState();
  }

  private randomSpawnTier(): number {
    // Weighted: lower tiers more common
    const weights = [5, 4, 3, 2, 1];
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) return i + 1;
    }
    return 1;
  }

  private emitState() {
    if (this.onStateChange) {
      this.onStateChange({ ...this.state });
    }
  }

  setDropX(x: number) {
    if (this.state.gameOver) return;
    const tierDef = getTier(this.state.currentTier);
    const minX = tierDef.radius + 2;
    const maxX = GAME_WIDTH - tierDef.radius - 2;
    this.dropX = Math.max(minX, Math.min(maxX, x));
  }

  setDragging(dragging: boolean) {
    this.isDragging = dragging;
  }

  drop() {
    if (!this.canDrop || this.state.gameOver) return;

    const tierDef = getTier(this.state.currentTier);
    const body = this.createBody(this.dropX, DROP_ZONE_Y, tierDef);
    Matter.Composite.add(this.world, body);
    this.bodies.set(body.id, this.state.currentTier);

    playDropSound();

    this.state.currentTier = this.state.nextTier;
    this.state.nextTier = this.randomSpawnTier();
    this.canDrop = false;
    this.dropCooldown = 0.35; // seconds

    this.emitState();
  }

  private createBody(x: number, y: number, tierDef: TierDef): Matter.Body {
    const body = Matter.Bodies.circle(x, y, tierDef.radius, {
      density: tierDef.density,
      restitution: tierDef.restitution,
      friction: tierDef.friction,
      frictionAir: 0.001,
      label: `tier-${tierDef.tier}`,
    });
    return body;
  }

  private handleCollisions(event: Matter.IEventCollision<Matter.Engine>) {
    for (const pair of event.pairs) {
      const tierA = this.bodies.get(pair.bodyA.id);
      const tierB = this.bodies.get(pair.bodyB.id);

      if (tierA === undefined || tierB === undefined) continue;
      if (tierA !== tierB) continue;
      if (tierA >= MAX_TIER) continue;
      if (this.merging.has(pair.bodyA.id) || this.merging.has(pair.bodyB.id))
        continue;

      // Mark as merging to prevent double-merge
      this.merging.add(pair.bodyA.id);
      this.merging.add(pair.bodyB.id);

      // Merge!
      const newTier = tierA + 1;
      const midX = (pair.bodyA.position.x + pair.bodyB.position.x) / 2;
      const midY = (pair.bodyA.position.y + pair.bodyB.position.y) / 2;

      // Remove old bodies
      Matter.Composite.remove(this.world, pair.bodyA);
      Matter.Composite.remove(this.world, pair.bodyB);
      this.bodies.delete(pair.bodyA.id);
      this.bodies.delete(pair.bodyB.id);
      this.merging.delete(pair.bodyA.id);
      this.merging.delete(pair.bodyB.id);
      this.dangerTimers.delete(pair.bodyA.id);
      this.dangerTimers.delete(pair.bodyB.id);

      // Create new body
      const newTierDef = getTier(newTier);
      const newBody = this.createBody(midX, midY, newTierDef);
      Matter.Composite.add(this.world, newBody);
      this.bodies.set(newBody.id, newTier);

      // Combo
      if (this.state.comboTimer > 0) {
        this.state.combo++;
        playComboSound(this.state.combo);
      } else {
        this.state.combo = 1;
      }
      this.state.comboTimer = 1.5; // seconds

      // Score
      const points = newTierDef.score * this.state.combo;
      this.state.score += points;

      // Track highest tier
      if (newTier > this.state.highestTierReached) {
        this.state.highestTierReached = newTier;
      }

      // Effects
      this.effects.spawnMergeParticles(midX, midY, newTierDef.color, newTier);
      this.effects.addScorePopup(midX, midY, points, this.state.combo);
      this.effects.triggerShake(newTier);
      playMergeSound(newTier);

      this.emitState();
    }
  }

  private checkGameOver() {
    const now = Date.now();

    for (const [bodyId, tier] of this.bodies) {
      const body = Matter.Composite.allBodies(this.world).find(
        (b) => b.id === bodyId,
      );
      if (!body) continue;

      const tierDef = getTier(tier);
      const topY = body.position.y - tierDef.radius;

      if (topY < DANGER_LINE_Y && Math.abs(body.velocity.y) < 0.5) {
        if (!this.dangerTimers.has(bodyId)) {
          this.dangerTimers.set(bodyId, now);
        } else {
          const elapsed = now - this.dangerTimers.get(bodyId)!;
          if (elapsed > DANGER_TIME_LIMIT) {
            this.gameOver();
            return;
          }
        }
      } else {
        this.dangerTimers.delete(bodyId);
      }
    }
  }

  private gameOver() {
    this.state.gameOver = true;
    if (this.state.score > this.state.bestScore) {
      this.state.bestScore = this.state.score;
      if (typeof window !== "undefined") {
        localStorage.setItem("cosmic-merge-best", String(this.state.score));
      }
    }
    playGameOverSound();
    this.emitState();
  }

  restart() {
    // Clear all bodies except walls
    const bodiesToRemove = Matter.Composite.allBodies(this.world).filter(
      (b) => !b.isStatic,
    );
    for (const b of bodiesToRemove) {
      Matter.Composite.remove(this.world, b);
    }
    this.bodies.clear();
    this.merging.clear();
    this.dangerTimers.clear();
    this.effects.particles = [];
    this.effects.scorePopups = [];

    this.state = {
      score: 0,
      bestScore: this.state.bestScore,
      gameOver: false,
      currentTier: this.randomSpawnTier(),
      nextTier: this.randomSpawnTier(),
      highestTierReached: 1,
      combo: 0,
      comboTimer: 0,
    };
    this.canDrop = true;
    this.dropCooldown = 0;
    this.dropX = GAME_WIDTH / 2;
    this.emitState();
  }

  // Special effects for high-tier bodies
  private applySpecialEffects() {
    for (const [bodyId, tier] of this.bodies) {
      const tierDef = getTier(tier);
      if (!tierDef.special) continue;

      const body = Matter.Composite.allBodies(this.world).find(
        (b) => b.id === bodyId,
      );
      if (!body) continue;

      if (tierDef.special === "attract") {
        // Black hole: attract nearby small bodies
        for (const [otherId, otherTier] of this.bodies) {
          if (otherId === bodyId) continue;
          if (otherTier >= tier) continue;
          const otherBody = Matter.Composite.allBodies(this.world).find(
            (b) => b.id === otherId,
          );
          if (!otherBody) continue;

          const dx = body.position.x - otherBody.position.x;
          const dy = body.position.y - otherBody.position.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < 200 && dist > tierDef.radius + getTier(otherTier).radius) {
            const force = 0.000003 * (1 / Math.max(dist, 50));
            Matter.Body.applyForce(otherBody, otherBody.position, {
              x: dx * force,
              y: dy * force,
            });
          }
        }
      }
    }
  }

  private renderBody(body: Matter.Body, tier: number) {
    const ctx = this.ctx;
    const tierDef = getTier(tier);
    const { x, y } = body.position;

    ctx.save();

    // Special rendering
    if (tierDef.special === "rainbow") {
      // Rainbow gradient for galaxy
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, tierDef.radius);
      const hue = this.rainbowHue;
      gradient.addColorStop(0, `hsl(${hue}, 100%, 80%)`);
      gradient.addColorStop(0.3, `hsl(${(hue + 60) % 360}, 100%, 60%)`);
      gradient.addColorStop(0.6, `hsl(${(hue + 120) % 360}, 100%, 50%)`);
      gradient.addColorStop(1, `hsl(${(hue + 240) % 360}, 80%, 30%)`);
      ctx.fillStyle = gradient;
    } else if (tierDef.special === "glow") {
      // Star glow
      ctx.shadowColor = tierDef.glowColor || "#FFD700";
      ctx.shadowBlur = 20 + Math.sin(Date.now() * 0.005) * 10;
      ctx.fillStyle = tierDef.color;
    } else if (tierDef.special === "attract") {
      // Black hole
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, tierDef.radius);
      gradient.addColorStop(0, "#000000");
      gradient.addColorStop(0.7, "#1a1a2e");
      gradient.addColorStop(0.9, "#4a0080");
      gradient.addColorStop(1, "#8B00FF");
      ctx.fillStyle = gradient;
      ctx.shadowColor = "#8B00FF";
      ctx.shadowBlur = 15;
    } else {
      ctx.fillStyle = tierDef.color;
    }

    // Draw circle
    ctx.beginPath();
    ctx.arc(x, y, tierDef.radius, 0, Math.PI * 2);
    ctx.fill();

    // Inner highlight
    if (!tierDef.special) {
      const gradient = ctx.createRadialGradient(
        x - tierDef.radius * 0.3,
        y - tierDef.radius * 0.3,
        0,
        x,
        y,
        tierDef.radius,
      );
      gradient.addColorStop(0, "rgba(255,255,255,0.3)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, tierDef.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Emoji
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    const fontSize = Math.max(12, tierDef.radius * 0.7);
    ctx.font = `${fontSize}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tierDef.emoji, x, y + 1);

    ctx.restore();
  }

  private render() {
    const ctx = this.ctx;
    const shake = this.effects.getShakeOffset();

    ctx.save();
    ctx.translate(shake.x, shake.y);

    // Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    bgGrad.addColorStop(0, "#0a0a1a");
    bgGrad.addColorStop(0.5, "#0d0d2b");
    bgGrad.addColorStop(1, "#1a0a2e");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Stars in background
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    for (let i = 0; i < 50; i++) {
      const sx = (i * 137.5) % GAME_WIDTH;
      const sy = (i * 213.7) % GAME_HEIGHT;
      const size = (i % 3) + 0.5;
      ctx.beginPath();
      ctx.arc(sx, sy, size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Danger line
    ctx.strokeStyle = this.state.gameOver
      ? "rgba(255,0,0,0.8)"
      : "rgba(255,50,50,0.3)";
    ctx.lineWidth = 1;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(0, DANGER_LINE_Y);
    ctx.lineTo(GAME_WIDTH, DANGER_LINE_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Drop guide line
    if (!this.state.gameOver && this.canDrop) {
      ctx.strokeStyle = "rgba(255,255,255,0.15)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.moveTo(this.dropX, DROP_ZONE_Y);
      ctx.lineTo(this.dropX, GAME_HEIGHT);
      ctx.stroke();
      ctx.setLineDash([]);

      // Preview of current piece
      const currentTier = getTier(this.state.currentTier);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = currentTier.color;
      ctx.beginPath();
      ctx.arc(this.dropX, DROP_ZONE_Y, currentTier.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.8;
      const fontSize = Math.max(10, currentTier.radius * 0.6);
      ctx.font = `${fontSize}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(currentTier.emoji, this.dropX, DROP_ZONE_Y + 1);
      ctx.globalAlpha = 1;
    }

    // Render all game bodies
    for (const [bodyId, tier] of this.bodies) {
      const body = Matter.Composite.allBodies(this.world).find(
        (b) => b.id === bodyId,
      );
      if (body) {
        this.renderBody(body, tier);
      }
    }

    // Effects
    this.effects.render(ctx);

    // Game over overlay
    if (this.state.gameOver) {
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      ctx.fillStyle = "#fff";
      ctx.font = "bold 36px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("GAME OVER", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 60);

      ctx.font = "24px sans-serif";
      ctx.fillText(
        `Score: ${this.state.score.toLocaleString()}`,
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2 - 10,
      );

      if (this.state.score >= this.state.bestScore) {
        ctx.fillStyle = "#FFD700";
        ctx.font = "bold 18px sans-serif";
        ctx.fillText("NEW BEST!", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 25);
      }

      ctx.fillStyle = "#fff";
      ctx.font = "16px sans-serif";
      ctx.fillText(
        `Best: ${this.state.bestScore.toLocaleString()}`,
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2 + 55,
      );

      const highestTier = getTier(this.state.highestTierReached);
      ctx.fillText(
        `最大: ${highestTier.emoji} ${highestTier.name}`,
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2 + 85,
      );

      // Restart button
      ctx.fillStyle = "#4a9eff";
      const btnX = GAME_WIDTH / 2 - 80;
      const btnY = GAME_HEIGHT / 2 + 110;
      const btnW = 160;
      const btnH = 45;
      ctx.beginPath();
      ctx.roundRect(btnX, btnY, btnW, btnH, 10);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText("もう1回", GAME_WIDTH / 2, btnY + btnH / 2 + 1);
    }

    ctx.restore();
  }

  private gameLoop(time: number) {
    if (this.destroyed) return;

    const dt = this.lastTime
      ? Math.min((time - this.lastTime) / 1000, 0.05)
      : 1 / 60;
    this.lastTime = time;

    if (!this.state.gameOver) {
      // Update physics
      Matter.Engine.update(this.engine, dt * 1000);

      // Drop cooldown
      if (!this.canDrop) {
        this.dropCooldown -= dt;
        if (this.dropCooldown <= 0) {
          this.canDrop = true;
        }
      }

      // Combo timer
      if (this.state.comboTimer > 0) {
        this.state.comboTimer -= dt;
        if (this.state.comboTimer <= 0) {
          this.state.combo = 0;
        }
      }

      // Special effects (black hole attraction)
      this.applySpecialEffects();

      // Check game over
      this.checkGameOver();
    }

    // Update effects
    this.effects.update(dt);
    this.rainbowHue = (this.rainbowHue + 1) % 360;

    // Render
    this.render();

    this.animFrame = requestAnimationFrame((t) => this.gameLoop(t));
  }

  start() {
    this.animFrame = requestAnimationFrame((t) => this.gameLoop(t));
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.animFrame);
    Matter.Engine.clear(this.engine);
  }

  // Handle click/tap on game over screen
  handleGameOverClick(x: number, y: number): boolean {
    if (!this.state.gameOver) return false;
    const btnX = GAME_WIDTH / 2 - 80;
    const btnY = GAME_HEIGHT / 2 + 110;
    const btnW = 160;
    const btnH = 45;
    if (x >= btnX && x <= btnX + btnW && y >= btnY && y <= btnY + btnH) {
      this.restart();
      return true;
    }
    return false;
  }

  getGameWidth() {
    return GAME_WIDTH;
  }
  getGameHeight() {
    return GAME_HEIGHT;
  }
}
