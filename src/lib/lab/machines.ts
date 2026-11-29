export const SENSORS = ["temperature", "vibration", "current"] as const;
export type Sensor = (typeof SENSORS)[number];
export type Reading = Record<Sensor, number>;

export const SENSOR_INFO: Record<Sensor, { label: string; unit: string }> = {
  temperature: { label: "Temperature", unit: "°C" },
  vibration: { label: "Vibration", unit: "mm/s" },
  current: { label: "Current", unit: "A" },
};

