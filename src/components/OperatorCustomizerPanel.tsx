import React from 'react';
import { ArrowLeft, Dices, Palette, Shield, Sparkles, Swords } from 'lucide-react';
import type {
  ArmorStyle,
  BackpackStyle,
  HelmetStyle,
  MeleeStyle,
  OperatorAppearance,
  OutfitStyle,
  VisorStyle,
  WeaponId,
} from '../shared/types';
import { AudioEngine } from '../game/AudioEngine';

interface OperatorCustomizerPanelProps {
  appearance: OperatorAppearance;
  onChange: (next: OperatorAppearance) => void;
  onPreviewWeapon?: (weaponId: WeaponId) => void;
  onClose: () => void;
}

const PRESETS: { label: string; app: OperatorAppearance }[] = [
  {
    label: 'Soldado Desierto',
    app: {
      outfit: 'desert',
      helmet: 'beanie',
      visor: 'none',
      armor: 'specops',
      backpack: 'assault',
      meleeStyle: 'tactical',
      armorColor: '#5c5f43',
      glowColor: '#22d3ee',
    },
  },
  {
    label: 'SWAT Pesado',
    app: {
      outfit: 'swat',
      helmet: 'tactical',
      visor: 'none',
      armor: 'specops',
      backpack: 'assault',
      meleeStyle: 'tactical',
      armorColor: '#4b5542',
      glowColor: '#22d3ee',
    },
  },
  {
    label: 'Mercenario Bufanda',
    app: {
      outfit: 'mercenary',
      helmet: 'cap',
      visor: 'sunglasses',
      armor: 'recon',
      backpack: 'assault',
      meleeStyle: 'tactical',
      scarfColor: '#991b1b',
      armorColor: '#1e293b',
      glowColor: '#f59e0b',
    },
  },
  {
    label: 'Ciber Exo',
    app: {
      outfit: 'cyber',
      helmet: 'visor',
      visor: 'cyan',
      armor: 'exo',
      backpack: 'thruster',
      meleeStyle: 'amethyst_sword',
      armorColor: '#0284c7',
      glowColor: '#22d3ee',
    },
  },
];

const OUTFIT_OPTIONS: { id: OutfitStyle; label: string }[] = [
  { id: 'desert', label: 'Camo Desierto' },
  { id: 'swat', label: 'SWAT Oliva' },
  { id: 'mercenary', label: 'Mercenario + Bufanda' },
  { id: 'cyber', label: 'Armadura Ciber' },
  { id: 'arctic', label: 'Ártico Blanco' },
  { id: 'void', label: 'Operador del Vacío' },
];

const HELMET_OPTIONS: { id: HelmetStyle; label: string }[] = [
  { id: 'tactical', label: 'Casco + Pasamontañas' },
  { id: 'beanie', label: 'Gorro Tejido' },
  { id: 'cap', label: 'Gorra + Auriculares' },
  { id: 'visor', label: 'Aero Visor' },
  { id: 'hood', label: 'Capucha Sigilo' },
  { id: 'juggernaut', label: 'Juggernaut' },
];

const VISOR_OPTIONS: { id: VisorStyle; label: string }[] = [
  { id: 'none', label: 'Sin Visor' },
  { id: 'sunglasses', label: 'Lentes Oscuros' },
  { id: 'nvg', label: 'Gafas NVG x4' },
  { id: 'cyan', label: 'Visor Neón' },
  { id: 'cyber', label: 'Láser Cyber' },
  { id: 'tactical', label: 'Gafas Tácticas' },
];

const ARMOR_OPTIONS: { id: ArmorStyle; label: string }[] = [
  { id: 'recon', label: 'Ligero Recon' },
  { id: 'specops', label: 'Chaleco MOLLE' },
  { id: 'exo', label: 'Exoesqueleto' },
];

const BACKPACK_OPTIONS: { id: BackpackStyle; label: string }[] = [
  { id: 'assault', label: 'Mochila Asalto' },
  { id: 'thruster', label: 'Propulsores' },
  { id: 'blades', label: 'Doble Katana' },
  { id: 'none', label: 'Sin Mochila' },
];

const MELEE_OPTIONS: { id: MeleeStyle; label: string }[] = [
  { id: 'tactical', label: 'Cuchillo Táctico' },
  { id: 'pixel_sword', label: 'Espada Diamante' },
  { id: 'ruby_axe', label: 'Hacha Rubí' },
  { id: 'amethyst_sword', label: 'Espada Amatista' },
  { id: 'sapphire_hammer', label: 'Martillo Zafiro' },
  { id: 'jade_dagger', label: 'Daga Jade' },
  { id: 'ion_claymore', label: 'Claymore Ion' },
  { id: 'ember_spear', label: 'Lanza de Brasas' },
  { id: 'plasma_katana', label: 'Katana Plasma' },
  { id: 'void_sickle', label: 'Guadaña Vacío' },
];

const ARMOR_COLORS = [
  '#4b5542',
  '#5c5f43',
  '#1e293b',
  '#78573a',
  '#0284c7',
  '#7c3aed',
  '#991b1b',
  '#e2e8f0',
];

const GLOW_COLORS = [
  '#22d3ee',
  '#f59e0b',
  '#f43f5e',
  '#22c55e',
  '#a855f7',
  '#ffffff',
];

export const OperatorCustomizerPanel: React.FC<OperatorCustomizerPanelProps> = ({
  appearance,
  onChange,
  onPreviewWeapon,
  onClose,
}) => {
  const randomize = () => {
    AudioEngine.playUiClick();
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    onChange({
      outfit: pick(OUTFIT_OPTIONS).id,
      helmet: pick(HELMET_OPTIONS).id,
      visor: pick(VISOR_OPTIONS).id,
      armor: pick(ARMOR_OPTIONS).id,
      backpack: pick(BACKPACK_OPTIONS).id,
      meleeStyle: pick(MELEE_OPTIONS).id,
      armorColor: pick(ARMOR_COLORS),
      glowColor: pick(GLOW_COLORS),
      armorPattern: pick(['solid', 'camo', 'stripes', 'hex'] as const),
      operatorMark: pick(['none', 'wolf', 'phoenix', 'viper'] as const),
    });
  };

  return (
    <div className="w-full max-w-md rounded-2xl border-2 border-cyan-400/45 bg-[#070c18]/96 p-4 flex flex-col gap-3 shadow-2xl max-h-[82vh] overflow-y-auto">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div>
          <h2 className="font-display text-base font-extrabold text-white tracking-wide flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-400" />
            TALLER DE OPERADOR 3D
          </h2>
          <p className="text-[11px] text-slate-400">
            100% cosmético · Vista Blender en tiempo real
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={randomize}
            title="Estilo aleatorio"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 transition-colors"
          >
            <Dices className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              AudioEngine.playUiClick();
              onClose();
            }}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold text-xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Listo
          </button>
        </div>
      </div>

      {/* Quick Presets matching the 3 Soldado + Cyber concepts */}
      <div>
        <div className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wider mb-1.5">
          Estilos Predefinidos
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => {
                AudioEngine.playUiClick();
                onChange({ ...p.app, meleeStyle: appearance.meleeStyle ?? p.app.meleeStyle });
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 transition-colors truncate text-left"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Uniforme / Traje */}
      <div>
        <div className="text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider mb-1">
          Uniforme / Camuflaje
        </div>

        <div>
          <div className="text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider mb-1">
            Patrón y Emblema
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['solid', 'camo', 'stripes', 'hex'] as const).map((pattern) => (
              <button
                key={pattern}
                type="button"
                onClick={() => onChange({ ...appearance, armorPattern: pattern })}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                  (appearance.armorPattern ?? 'solid') === pattern
                    ? 'border-cyan-400 bg-cyan-500/20 text-white'
                    : 'border-slate-800 bg-slate-950/85 text-slate-400'
                }`}
              >
                {pattern === 'solid' ? 'Sólido' : pattern === 'camo' ? 'Camuflaje' : pattern === 'stripes' ? 'Rayas' : 'Hexagonal'}
              </button>
            ))}
            {(['none', 'wolf', 'phoenix', 'viper'] as const).map((mark) => (
              <button
                key={mark}
                type="button"
                onClick={() => onChange({ ...appearance, operatorMark: mark })}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                  (appearance.operatorMark ?? 'none') === mark
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-800 bg-slate-950/85 text-slate-400'
                }`}
              >
                {mark === 'none' ? 'Sin emblema' : mark === 'wolf' ? 'Lobo' : mark === 'phoenix' ? 'Fénix' : 'Víboras'}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {OUTFIT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => {
                AudioEngine.playUiClick();
                onChange({ ...appearance, outfit: opt.id });
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all truncate ${
                (appearance.outfit ?? 'swat') === opt.id
                  ? 'bg-cyan-500/25 border-cyan-400 text-white shadow'
                  : 'bg-slate-950/85 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Casco / Cabeza */}
      <div>
        <div className="text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider mb-1">
          Cabeza / Casco
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {HELMET_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => {
                AudioEngine.playUiClick();
                onChange({ ...appearance, helmet: opt.id });
              }}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-all truncate ${
                appearance.helmet === opt.id
                  ? 'bg-cyan-500/25 border-cyan-400 text-white shadow'
                  : 'bg-slate-950/85 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Visor / Lentes */}
      <div>
        <div className="text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider mb-1">
          Lentes / Visor Óptico
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {VISOR_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => {
                AudioEngine.playUiClick();
                onChange({ ...appearance, visor: opt.id });
              }}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-all truncate ${
                appearance.visor === opt.id
                  ? 'bg-cyan-500/25 border-cyan-400 text-white shadow'
                  : 'bg-slate-950/85 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chaleco + Mochila */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <div className="text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider mb-1">
            Chaleco
          </div>
          <div className="grid grid-cols-1 gap-1">
            {ARMOR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  AudioEngine.playUiClick();
                  onChange({ ...appearance, armor: opt.id });
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all truncate ${
                  appearance.armor === opt.id
                    ? 'bg-cyan-500/25 border-cyan-400 text-white'
                    : 'bg-slate-950/85 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wider mb-1">
            Mochila / Espalda
          </div>
          <div className="grid grid-cols-1 gap-1">
            {BACKPACK_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  AudioEngine.playUiClick();
                  onChange({ ...appearance, backpack: opt.id });
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all truncate ${
                  appearance.backpack === opt.id
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-950/85 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Arma Cuerpo a Cuerpo (Slot 3) */}
      <div>
        <div className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
          <Swords className="w-3.5 h-3.5" /> Modelo Cuerpo a Cuerpo (Slot 3)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {MELEE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => {
                AudioEngine.playUiClick();
                onChange({ ...appearance, meleeStyle: opt.id });
                onPreviewWeapon?.('knife');
              }}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-all truncate ${
                (appearance.meleeStyle ?? 'tactical') === opt.id
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow'
                  : 'bg-slate-950/85 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Colores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-800">
        <div>
          <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5 mb-1.5">
            <Palette className="w-3.5 h-3.5 text-cyan-400" />
            Color Chaleco
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {ARMOR_COLORS.map((col) => (
              <button
                key={col}
                onClick={() => {
                  AudioEngine.playUiClick();
                  onChange({ ...appearance, armorColor: col });
                }}
                aria-label={`Color chaleco ${col}`}
                className={`w-6 h-6 rounded-md border-2 transition-transform ${
                  appearance.armorColor === col
                    ? 'border-white scale-110 shadow-md'
                    : 'border-slate-700 hover:scale-105'
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5 mb-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Color Energía / Neón
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {GLOW_COLORS.map((col) => (
              <button
                key={col}
                onClick={() => {
                  AudioEngine.playUiClick();
                  onChange({ ...appearance, glowColor: col });
                }}
                aria-label={`Color neón ${col}`}
                className={`w-6 h-6 rounded-md border-2 transition-transform ${
                  appearance.glowColor === col
                    ? 'border-white scale-110 shadow-md'
                    : 'border-slate-700 hover:scale-105'
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
