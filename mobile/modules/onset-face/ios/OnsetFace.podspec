Pod::Spec.new do |s|
  s.name           = 'OnsetFace'
  s.version        = '1.0.0'
  s.summary        = 'Face blendshapes from the front camera for Onset'
  s.description    = 'Reads ARKit face blendshapes during a Practice turn. No image is kept or sent.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'
  s.frameworks     = 'ARKit', 'AVFoundation'

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
