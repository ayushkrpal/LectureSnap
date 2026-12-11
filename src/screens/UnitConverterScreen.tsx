import React, {useMemo, useState} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';

type CategoryKey =
  | 'length'
  | 'mass'
  | 'pressure'
  | 'energy'
  | 'temperature'
  | 'angle'
  | 'data';

interface UnitDef {
  id: string;
  label: string;
  symbol: string;
  /** Factor to convert 1 unit -> base unit (unused for temperature) */
  toBase: number;
}

interface CategoryDef {
  key: CategoryKey;
  label: string;
  icon: string;
  units: UnitDef[];
}

const CATEGORIES: CategoryDef[] = [
  {
    key: 'length',
    label: 'Length',
    icon: 'ruler',
    units: [
      {id: 'mm', label: 'Millimetre', symbol: 'mm', toBase: 0.001},
      {id: 'cm', label: 'Centimetre', symbol: 'cm', toBase: 0.01},
      {id: 'm', label: 'Metre', symbol: 'm', toBase: 1},
      {id: 'km', label: 'Kilometre', symbol: 'km', toBase: 1000},
      {id: 'in', label: 'Inch', symbol: 'in', toBase: 0.0254},
      {id: 'ft', label: 'Foot', symbol: 'ft', toBase: 0.3048},
      {id: 'yd', label: 'Yard', symbol: 'yd', toBase: 0.9144},
      {id: 'mi', label: 'Mile', symbol: 'mi', toBase: 1609.344},
    ],
  },
  {
    key: 'mass',
    label: 'Mass',
    icon: 'weight-kilogram',
    units: [
      {id: 'mg', label: 'Milligram', symbol: 'mg', toBase: 0.000001},
      {id: 'g', label: 'Gram', symbol: 'g', toBase: 0.001},
      {id: 'kg', label: 'Kilogram', symbol: 'kg', toBase: 1},
      {id: 't', label: 'Metric Tonne', symbol: 't', toBase: 1000},
      {id: 'oz', label: 'Ounce', symbol: 'oz', toBase: 0.028349523125},
      {id: 'lb', label: 'Pound', symbol: 'lb', toBase: 0.45359237},
    ],
  },
  {
    key: 'pressure',
    label: 'Pressure',
    icon: 'gauge',
    units: [
      {id: 'pa', label: 'Pascal', symbol: 'Pa', toBase: 1},
      {id: 'kpa', label: 'Kilopascal', symbol: 'kPa', toBase: 1000},
      {id: 'mpa', label: 'Megapascal', symbol: 'MPa', toBase: 1_000_000},
      {id: 'bar', label: 'Bar', symbol: 'bar', toBase: 100_000},
      {id: 'atm', label: 'Atmosphere', symbol: 'atm', toBase: 101_325},
      {id: 'psi', label: 'PSI', symbol: 'psi', toBase: 6894.757293168},
      {id: 'mmhg', label: 'mmHg', symbol: 'mmHg', toBase: 133.322387415},
    ],
  },
  {
    key: 'energy',
    label: 'Energy',
    icon: 'flash-outline',
    units: [
      {id: 'j', label: 'Joule', symbol: 'J', toBase: 1},
      {id: 'kj', label: 'Kilojoule', symbol: 'kJ', toBase: 1000},
      {id: 'mj', label: 'Megajoule', symbol: 'MJ', toBase: 1_000_000},
      {id: 'cal', label: 'Calorie', symbol: 'cal', toBase: 4.184},
      {id: 'kcal', label: 'Kilocalorie', symbol: 'kcal', toBase: 4184},
      {id: 'wh', label: 'Watt-hour', symbol: 'Wh', toBase: 3600},
      {id: 'kwh', label: 'Kilowatt-hour', symbol: 'kWh', toBase: 3_600_000},
      {id: 'ev', label: 'Electronvolt', symbol: 'eV', toBase: 1.602176634e-19},
    ],
  },
  {
    key: 'temperature',
    label: 'Temperature',
    icon: 'thermometer',
    units: [
      {id: 'c', label: 'Celsius', symbol: '°C', toBase: 1},
      {id: 'f', label: 'Fahrenheit', symbol: '°F', toBase: 1},
      {id: 'k', label: 'Kelvin', symbol: 'K', toBase: 1},
    ],
  },
  {
    key: 'angle',
    label: 'Angle',
    icon: 'angle-acute',
    units: [
      {id: 'deg', label: 'Degree', symbol: 'deg', toBase: 1},
      {id: 'rad', label: 'Radian', symbol: 'rad', toBase: 180 / Math.PI},
      {id: 'grad', label: 'Gradian', symbol: 'grad', toBase: 0.9},
    ],
  },
  {
    key: 'data',
    label: 'Data',
    icon: 'database-outline',
    units: [
      {id: 'b', label: 'Byte', symbol: 'B', toBase: 1},
      {id: 'kb', label: 'Kilobyte', symbol: 'KB', toBase: 1e3},
      {id: 'mb', label: 'Megabyte', symbol: 'MB', toBase: 1e6},
      {id: 'gb', label: 'Gigabyte', symbol: 'GB', toBase: 1e9},
      {id: 'tb', label: 'Terabyte', symbol: 'TB', toBase: 1e12},
      {id: 'kib', label: 'Kibibyte', symbol: 'KiB', toBase: 1024},
      {id: 'mib', label: 'Mebibyte', symbol: 'MiB', toBase: 1024 ** 2},
      {id: 'gib', label: 'Gibibyte', symbol: 'GiB', toBase: 1024 ** 3},
    ],
  },
];

function convertValue(
  value: number,
  category: CategoryKey,
  fromUnit: UnitDef,
  toUnit: UnitDef,
): number {
  if (fromUnit.id === toUnit.id) {
    return value;
  }
  if (category === 'temperature') {
    let celsius = value;
    if (fromUnit.id === 'f') {
      celsius = ((value - 32) * 5) / 9;
    } else if (fromUnit.id === 'k') {
      celsius = value - 273.15;
    }
    if (toUnit.id === 'f') {
      return (celsius * 9) / 5 + 32;
    }
    if (toUnit.id === 'k') {
      return celsius + 273.15;
    }
    return celsius;
  }
  return (value * fromUnit.toBase) / toUnit.toBase;
}

function formatNumber(val: number): string {
  if (!Number.isFinite(val)) {
    return '—';
  }
  if (val === 0) {
    return '0';
  }
  const abs = Math.abs(val);
  if (abs >= 1e9 || abs < 1e-4) {
    return val.toExponential(4).replace(/\.?0+e/, 'e');
  }
  return Number(val.toPrecision(7)).toString();
}

export const UnitConverterScreen: React.FC = () => {
  const theme = useAppTheme();
  const [catKey, setCatKey] = useState<CategoryKey>('length');
  const [inputText, setInputText] = useState('1');
  const [fromId, setFromId] = useState('m');
  const [toId, setToId] = useState('cm');

  const category = useMemo(
    () => CATEGORIES.find(c => c.key === catKey) ?? CATEGORIES[0],
    [catKey],
  );

  const fromUnit =
    category.units.find(u => u.id === fromId) ?? category.units[0];
  const toUnit =
    category.units.find(u => u.id === toId) ??
    category.units[1] ??
    category.units[0];

  const numericInput = parseFloat(inputText.replace(',', '.'));
  const hasValidNumber = inputText.trim() !== '' && !Number.isNaN(numericInput);

  const primaryResult = hasValidNumber
    ? formatNumber(convertValue(numericInput, catKey, fromUnit, toUnit))
    : '—';

  const handleSelectCategory = (next: CategoryDef) => {
    setCatKey(next.key);
    setFromId(next.units[0].id);
    setToId((next.units[1] ?? next.units[0]).id);
  };

  const handleSwap = () => {
    const prevFrom = fromUnit.id;
    setFromId(toUnit.id);
    setToId(prevFrom);
  };

  return (
    <ScrollView
      style={[styles.container, {backgroundColor: theme.background}]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      {/* Category Selector */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryRow}>
        {CATEGORIES.map(cat => {
          const active = cat.key === catKey;
          return (
            <Pressable
              key={cat.key}
              onPress={() => handleSelectCategory(cat)}
              style={[
                styles.categoryChip,
                {
                  backgroundColor: active ? theme.ink : theme.surfaceMuted,
                  borderColor: active ? theme.ink : theme.border,
                },
              ]}>
              <Icon
                name={cat.icon}
                size={15}
                color={
                  active
                    ? theme.isDark
                      ? '#111111'
                      : '#FFFFFF'
                    : theme.textSecondary
                }
              />
              <Text
                style={[
                  styles.categoryChipText,
                  {
                    color: active
                      ? theme.isDark
                        ? '#111111'
                        : '#FFFFFF'
                      : theme.textSecondary,
                  },
                ]}>
                {cat.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Main Converter Card */}
      <View
        style={[
          styles.card,
          {backgroundColor: theme.surface, borderColor: theme.border},
        ]}>
        {/* From Input */}
        <Text style={[styles.fieldLabel, {color: theme.textMuted}]}>From</Text>
        <View
          style={[
            styles.inputRow,
            {backgroundColor: theme.surfaceMuted, borderColor: theme.border},
          ]}>
          <TextInput
            value={inputText}
            onChangeText={setInputText}
            placeholder="0"
            placeholderTextColor={theme.textMuted}
            keyboardType="decimal-pad"
            style={[styles.valueInput, {color: theme.textPrimary}]}
          />
          <Text style={[styles.inputUnit, {color: theme.textSecondary}]}>
            {fromUnit.symbol}
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.unitRow}>
          {category.units.map(u => {
            const active = u.id === fromUnit.id;
            return (
              <Pressable
                key={`from_${u.id}`}
                onPress={() => setFromId(u.id)}
                style={[
                  styles.unitChip,
                  {
                    backgroundColor: active
                      ? theme.primarySoft
                      : theme.surfaceMuted,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.unitChipText,
                    {color: active ? theme.primary : theme.textSecondary},
                  ]}>
                  {u.symbol}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Swap Divider */}
        <View style={styles.swapRow}>
          <View style={[styles.divider, {backgroundColor: theme.border}]} />
          <Pressable
            onPress={handleSwap}
            style={({pressed}) => [
              styles.swapBtn,
              {
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}>
            <Icon name="swap-vertical" size={18} color={theme.textPrimary} />
          </Pressable>
          <View style={[styles.divider, {backgroundColor: theme.border}]} />
        </View>

        {/* To Result */}
        <Text style={[styles.fieldLabel, {color: theme.textMuted}]}>To</Text>
        <View style={styles.resultRow}>
          <Text
            selectable
            style={[styles.resultValue, {color: theme.textPrimary}]}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {primaryResult}
          </Text>
          <Text style={[styles.resultSymbol, {color: theme.primary}]}>
            {toUnit.symbol}
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.unitRow}>
          {category.units.map(u => {
            const active = u.id === toUnit.id;
            return (
              <Pressable
                key={`to_${u.id}`}
                onPress={() => setToId(u.id)}
                style={[
                  styles.unitChip,
                  {
                    backgroundColor: active
                      ? theme.primarySoft
                      : theme.surfaceMuted,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.unitChipText,
                    {color: active ? theme.primary : theme.textSecondary},
                  ]}>
                  {u.symbol}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingTop: 14,
    paddingBottom: 40,
  },
  categoryRow: {
    paddingHorizontal: SPACING.screen,
    gap: 8,
    paddingBottom: 16,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  card: {
    marginHorizontal: SPACING.screen,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 16,
    marginBottom: 22,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.button,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  valueInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: '600',
    paddingVertical: 11,
  },
  inputUnit: {
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 8,
  },
  unitRow: {
    gap: 6,
    paddingVertical: 2,
  },
  unitChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  unitChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
    gap: 10,
  },
  divider: {
    flex: 1,
    height: 1,
  },
  swapBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginBottom: 10,
  },
  resultValue: {
    fontSize: 28,
    fontWeight: '600',
    letterSpacing: -0.5,
    flexShrink: 1,
  },
  resultSymbol: {
    fontSize: 16,
    fontWeight: '600',
  },
});
