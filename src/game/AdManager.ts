export interface AdNetworkAdapter {
  name: string;
  showInterstitial: (containerId: string, spotIndex: number, totalSpots: number) => Promise<void>;
  showRewarded: (containerId: string) => Promise<boolean>;
}

export interface AdCycleConfig {
  mapsPerCycle: number; // Default: every 5 maps played
  spotsPerCycle: 1 | 2; // Default: 1 or 2 brief spots
  spotDurationMs: number;
  rewardCoins: number;
}

export const DEFAULT_AD_CONFIG: AdCycleConfig = {
  mapsPerCycle: 5,
  spotsPerCycle: 2,
  spotDurationMs: 4000,
  rewardCoins: 100,
};

class AdManagerService {
  private config: AdCycleConfig = { ...DEFAULT_AD_CONFIG };
  private externalAdapter: AdNetworkAdapter | null = null;
  private activePlayback = false;

  public configure(partial: Partial<AdCycleConfig>) {
    this.config = { ...this.config, ...partial };
  }

  public getConfig(): AdCycleConfig {
    return this.config;
  }

  /**
   * Hook for AdSense, Poki SDK, or CrazyGames SDK without blocking the main game loop.
   */
  public registerAdapter(adapter: AdNetworkAdapter) {
    this.externalAdapter = adapter;
  }

  /**
   * Strict rule: NEVER display ads during active combat or mid-match.
   */
  public isAdAllowedNow(context: 'pre_match' | 'shop_rewarded' | 'in_match'): boolean {
    return context !== 'in_match';
  }

  /**
   * Returns true when `mapas_jugados` reaches the 5-map threshold.
   */
  public shouldTriggerCycleAd(mapasJugados: number): boolean {
    return mapasJugados >= this.config.mapsPerCycle;
  }

  public getMapsUntilNextAd(mapasJugados: number): number {
    return Math.max(0, this.config.mapsPerCycle - mapasJugados);
  }

  /**
   * Runs the pre-match ad cycle cleanly in #webstrike-prematch-ad-slot before entering the map.
   */
  public async runPreMatchCycle(
    onSpotProgress: (spotIndex: number, totalSpots: number, secondsLeft: number) => void
  ): Promise<void> {
    if (this.activePlayback) return;
    this.activePlayback = true;
    const total = this.config.spotsPerCycle;

    try {
      for (let i = 1; i <= total; i++) {
        if (this.externalAdapter) {
          onSpotProgress(i, total, Math.ceil(this.config.spotDurationMs / 1000));
          await this.externalAdapter.showInterstitial('webstrike-prematch-ad-slot', i, total);
        } else {
          await this.runTimerSpot(this.config.spotDurationMs, (sec) => {
            onSpotProgress(i, total, sec);
          });
        }
      }
    } finally {
      this.activePlayback = false;
    }
  }

  /**
   * Voluntary rewarded ad triggered from the Skin Shop ("Ver anuncio corto por +100 Strike Coins").
   */
  public async runRewardedAd(onSecondsTick: (secondsLeft: number) => void): Promise<boolean> {
    if (this.activePlayback) return false;
    this.activePlayback = true;
    try {
      if (this.externalAdapter) {
        return await this.externalAdapter.showRewarded('webstrike-rewarded-ad-slot');
      }
      await this.runTimerSpot(5000, onSecondsTick);
      return true;
    } finally {
      this.activePlayback = false;
    }
  }

  private runTimerSpot(durationMs: number, onTick: (secondsLeft: number) => void): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();
      let lastSec = -1;
      const step = () => {
        const elapsed = performance.now() - start;
        const remainingMs = Math.max(0, durationMs - elapsed);
        const sec = Math.ceil(remainingMs / 1000);
        if (sec !== lastSec) {
          lastSec = sec;
          onTick(sec);
        }
        if (remainingMs <= 0) {
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  }
}

export const AdManager = new AdManagerService();
