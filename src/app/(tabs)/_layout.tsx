// สี่แท็บที่ใช้งานได้แล้ว แต่ละแท็บจำหน้าที่เปิดค้างไว้ของตัวเอง
import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/ui/TabBar';
import { useColors } from '@/ui/theme';

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="(home)" />
      <Tabs.Screen name="(health)" />
      <Tabs.Screen name="(history)" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
