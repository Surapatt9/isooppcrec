Pod::Spec.new do |s|
  s.name           = 'PrivateStorage'
  s.version        = '1.0.0'
  s.summary        = 'Keeps the isoop database out of device backups'
  s.description    = 'Sets the iOS "excluded from backup" flag on the folder that holds the encrypted database'
  s.author         = 'isoop'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.swift'
end
