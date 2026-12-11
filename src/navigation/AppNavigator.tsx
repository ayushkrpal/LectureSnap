import React from 'react';
import {enableScreens} from 'react-native-screens';
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
} from '@react-navigation/native';

enableScreens(false);
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAppTheme} from '../context/ThemeContext';
import {CameraScreen} from '../screens/CameraScreen';
import {CourseDetailScreen} from '../screens/CourseDetailScreen';
import {DateDetailScreen} from '../screens/DateDetailScreen';
import {DocumentScannerScreen} from '../screens/DocumentScannerScreen';
import {FolderHubScreen} from '../screens/FolderHubScreen';
import {HomeScreen} from '../screens/HomeScreen';
import {PdfViewerScreen} from '../screens/PdfViewerScreen';
import {ReviewTimetableScreen} from '../screens/ReviewTimetableScreen';
import {SettingsScreen} from '../screens/SettingsScreen';
import {TimetableScreen} from '../screens/TimetableScreen';
import {ToolsScreen} from '../screens/ToolsScreen';
import {UnitConverterScreen} from '../screens/UnitConverterScreen';
import {UploadRoutineScreen} from '../screens/UploadRoutineScreen';
import {WeekDetailScreen} from '../screens/WeekDetailScreen';
import {RootStackParamList, TabParamList} from '../types/navigation';
import {formatDateKeyFriendly} from '../utils/dateWeekUtils';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const MainTabs: React.FC = () => {
  const theme = useAppTheme();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.ink,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
          marginTop: 2,
        },
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 8,
          elevation: 0,
          shadowOpacity: 0,
        },
      }}>
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: ({color}) => (
            <Icon name="home-outline" color={color} size={22} />
          ),
        }}
      />
      <Tab.Screen
        name="Timetable"
        component={TimetableScreen}
        options={{
          tabBarLabel: 'Timetable',
          tabBarIcon: ({color}) => (
            <Icon name="calendar-blank-outline" color={color} size={21} />
          ),
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarLabel: 'Settings',
          tabBarIcon: ({color}) => (
            <Icon name="cog-outline" color={color} size={21} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

export const AppNavigator: React.FC = () => {
  const theme = useAppTheme();

  const navTheme = {
    ...(theme.isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(theme.isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: theme.ink,
      background: theme.background,
      card: theme.surface,
      text: theme.textPrimary,
      border: theme.border,
    },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: {backgroundColor: theme.surface},
          headerTintColor: theme.textPrimary,
          headerTitleStyle: {
            fontSize: 17,
            fontWeight: '600',
          },
          headerShadowVisible: false,
        }}>
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{headerShown: false}}
        />
        <Stack.Screen
          name="FolderHub"
          component={FolderHubScreen}
          options={({route}) => ({title: route.params.title})}
        />
        <Stack.Screen
          name="Tools"
          component={ToolsScreen}
          options={{title: 'Tools'}}
        />
        <Stack.Screen
          name="DocumentScanner"
          component={DocumentScannerScreen}
          options={{title: 'Scan'}}
        />
        <Stack.Screen
          name="UnitConverter"
          component={UnitConverterScreen}
          options={{title: 'Unit Converter'}}
        />
        <Stack.Screen
          name="UploadRoutine"
          component={UploadRoutineScreen}
          options={{title: 'Upload Routine'}}
        />
        <Stack.Screen
          name="ReviewTimetable"
          component={ReviewTimetableScreen}
          options={{title: 'Review Timetable'}}
        />
        <Stack.Screen
          name="CourseDetail"
          component={CourseDetailScreen}
          options={({route}) => ({title: route.params.courseName})}
        />
        <Stack.Screen
          name="WeekDetail"
          component={WeekDetailScreen}
          options={({route}) => ({title: route.params.weekLabel})}
        />
        <Stack.Screen
          name="DateDetail"
          component={DateDetailScreen}
          options={({route}) => ({
            title: formatDateKeyFriendly(route.params.dateKey),
          })}
        />
        <Stack.Screen
          name="Camera"
          component={CameraScreen}
          options={{headerShown: false}}
        />
        <Stack.Screen
          name="PdfViewer"
          component={PdfViewerScreen}
          options={({route}) => ({title: route.params.title})}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
};
