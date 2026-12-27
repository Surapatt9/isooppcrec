// โครงนอกสุดของแอป: ตัวอักษร ฐานข้อมูล ธีม หน้าล็อก และแผ่นเลื่อนที่อยู่เหนือทุกหน้า
import { IBMPlexSansCondensed_500Medium } from '@expo-google-fonts/ibm-plex-sans-condensed/500Medium';
import { IBMPlexSansCondensed_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-condensed/600SemiBold';
import { IBMPlexSansCondensed_700Bold } from '@expo-google-fonts/ibm-plex-sans-condensed/700Bold';
import { IBMPlexSansThai_400Regular } from '@expo-google-fonts/ibm-plex-sans-thai/400Regular';
import { IBMPlexSansThai_500Medium } from '@expo-google-fonts/ibm-plex-sans-thai/500Medium';
import { IBMPlexSansThai_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-thai/600SemiBold';
import { IBMPlexSansThai_700Bold } from '@expo-google-fonts/ibm-plex-sans-thai/700Bold';
import { useFonts } from 'expo-font';
import { router, SplashScreen, Stack, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState, View, type HostInstance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useDisplay } from '@/i18n';
import { PrivacyCover, useCovered } from '@/privacy/privacyCover';
import { appState, openApp, useStartup } from '@/queries/useStartup';
import { webApp } from '@/queries/useWebApp';
import { SnackHost } from '@/ui/Notice';
import { SheetHost, useSheetOpen } from '@/ui/Sheet';
import { StartupProblem } from '@/ui/StartupProblem';
import { applyTheme, hideCover, setInert } from '@/ui/system';
import { useColors, useIsDark } from '@/ui/theme';
import { layout } from '@/ui/tokens';
import { WebNotices } from '@/ui/WebNotices';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const c = useColors();
  const dark = useIsDark();
  const { theme } = useDisplay();
  const { phase, welcomed } = useStartup();
  const sheetOpen = useSheetOpen();
  const covered = useCovered();
  const everything = useRef<HostInstance>(null);
  const pages = useRef<HostInstance>(null);
  const [fontsLoaded, fontsFailed] = useFonts({
    IBMPlexSansThai_400Regular, IBMPlexSansThai_500Medium, IBMPlexSansThai_600SemiBold, IBMPlexSansThai_700Bold,
    IBMPlexSansCondensed_500Medium, IBMPlexSansCondensed_600SemiBold, IBMPlexSansCondensed_700Bold,
  });
  // ฟอนต์โหลดไม่ได้ยังอ่านได้ด้วยฟอนต์ของมือถือ จึงไม่ค้างอยู่หน้าเปิดแอป
  const ready = phase !== 'opening' && (fontsLoaded || !!fontsFailed);

  useEffect(() => {
    void openApp();
    webApp.start();
    const change = AppState.addEventListener('change', (state) => (state === 'active' ? appState.returned() : appState.left()));
    return () => change.remove();
  }, []);
  useEffect(() => {
    if (!ready) return;
    SplashScreen.hide();
    hideCover();
  }, [ready]);
  useEffect(() => {
    webApp.followLinks(ready && phase === 'ready' ? (path) => router.navigate(path as Href) : null);
  }, [ready, phase]);
  useEffect(() => {
    applyTheme(theme, c.bg);
  }, [theme, c.bg]);
  useEffect(() => {
    setInert(everything.current, covered);
    setInert(pages.current, sheetOpen);
  }, [covered, sheetOpen, ready, phase]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {/* จอกว้างของแท็บเล็ตและคอมพิวเตอร์ยังอ่านเป็นคอลัมน์เดียวตรงกลาง */}
        <View ref={everything} style={{ flex: 1, width: '100%', maxWidth: layout.widest, alignSelf: 'center' }}>
        {phase === 'ready' ? (
          <>
            <View ref={pages} style={{ flex: 1 }} importantForAccessibility={sheetOpen ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={sheetOpen}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
                <Stack.Protected guard={welcomed} redirectTo="onboarding">
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="device/index" />
                  <Stack.Screen name="device/setup" />
                  <Stack.Screen name="device/diagnostics" />
                  <Stack.Screen name="settings" />
                  <Stack.Screen name="privacy" />
                </Stack.Protected>
                <Stack.Protected guard={!welcomed} redirectTo="(tabs)">
                  <Stack.Screen name="onboarding" options={{ animation: 'none' }} />
                </Stack.Protected>
                <Stack.Screen name="login" />
                <Stack.Screen name="consent/[purpose]" />
              </Stack>
            </View>
            <SheetHost />
            <SnackHost />
            <WebNotices />
          </>
        ) : (
          <StartupProblem phase={phase} />
        )}
        </View>
        <PrivacyCover />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
