Pod::Spec.new do |s|
  s.name           = 'MajdomoLoopBle'
  s.version        = '1.0.0'
  s.summary        = 'Read-only Bluetooth inspection of a MAJDOMO LOOP band'
  s.description    = 'Scans, connects, lists GATT services and receives standard heart rate with Core Bluetooth. It changes no settings on the band'
  s.author         = 'isoop'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'CoreBluetooth'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  # SDK ของผู้ผลิตจะผูกจากโฟลเดอร์ vendor/ หลังผ่านด่าน 1 และได้รับอนุญาต ระหว่างนี้โมดูล build ได้โดยไม่มี SDK
  s.source_files = '**/*.swift'
end
