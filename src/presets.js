// Realistic wattage ranges for common home appliances.
// idle    = standby / low setting / fan-only
// typical = normal everyday use
// max     = full load / highest setting
// hours   = a sensible default for hours used per day
export const PRESETS = [
  { name: 'Gaming PC',    icon: '🖥️', watts: { idle: 80,  typical: 350,  max: 650 },  hours: 4 },
  { name: 'Space Heater', icon: '🔥', watts: { idle: 10,  typical: 1000, max: 1500 }, hours: 6 },
  { name: 'Mini-Fridge',  icon: '🧊', watts: { idle: 5,   typical: 60,   max: 100 },  hours: 24 },
  { name: 'PS5/Xbox',     icon: '🎮', watts: { idle: 50,  typical: 160,  max: 220 },  hours: 3 },
  { name: 'Hair Dryer',   icon: '💨', watts: { idle: 800, typical: 1500, max: 1875 }, hours: 0.25 },
  { name: 'Wi-Fi Router', icon: '📶', watts: { idle: 6,   typical: 10,   max: 20 },   hours: 24 },
  { name: 'Window AC',    icon: '❄️', watts: { idle: 80,  typical: 900,  max: 1400 }, hours: 8 },
  { name: 'LED Monitor',  icon: '🖵',  watts: { idle: 15,  typical: 25,   max: 40 },   hours: 8 },
  { name: 'Box Fan',      icon: '🌀', watts: { idle: 30,  typical: 55,   max: 100 },  hours: 8 },
  { name: 'Coffee Maker', icon: '☕', watts: { idle: 2,   typical: 900,  max: 1200 }, hours: 0.25 },
  { name: 'TV',           icon: '📺', watts: { idle: 1,   typical: 100,  max: 200 },  hours: 4 },
  { name: 'Microwave',    icon: '🍲', watts: { idle: 3,   typical: 1000, max: 1500 }, hours: 0.25 },
]

export const MODES = ['idle', 'typical', 'max']
export const MODE_LABELS = { idle: 'Idle', typical: 'Typical', max: 'Max' }
