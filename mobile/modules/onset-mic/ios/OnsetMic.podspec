Pod::Spec.new do |s|
  s.name           = 'OnsetMic'
  s.version        = '1.0.0'
  s.summary        = 'Raw microphone capture and audio playback for Onset'
  s.description    = 'Records unprocessed 16 kHz mono PCM so the waveform can be measured, and plays the partner voice.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
