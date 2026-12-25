import type { GearKind } from "@prisma/client";
import type { IconName } from "@/components/icons/Icon";

export const KIND_ICON: Record<GearKind, IconName> = { GUITAR: "guitar", BASS: "bass", PICKUP: "pickup", AMP: "amp", CAB: "cab", PEDAL: "pedal", MULTIFX: "multifx", MODELER: "modeler", PLUGIN: "plugin" };
export const KIND_LABEL: Record<GearKind, string> = { GUITAR: "Guitars", BASS: "Basses", PICKUP: "Pickups", AMP: "Amps", CAB: "Cabs", PEDAL: "Pedals", MULTIFX: "Multi-FX", MODELER: "Modelers", PLUGIN: "Plugins" };
/** One of the set's colours for each kind, the same everywhere gear is listed. */
export const KIND_PAINT: Record<GearKind, string> = { GUITAR: "#c92a06", BASS: "#1a37ba", PICKUP: "#45205f", AMP: "#0f5040", CAB: "#7a1128", PEDAL: "#f7b500", MULTIFX: "#4a22b0", MODELER: "#0c5c6b", PLUGIN: "#4fd3b8" };
