/**
 * Android permissions ke aasan naam — i18n keys ke zariye.
 * Manifest mein "android.permission.INTERNET" aata hai — yahan sirf
 * chhota naam (e.g. "INTERNET") aata hai; jo na mile usay saaf kar
 * ke waisa hi dikhao. Asli labels dictionaries mein hain
 * (perm.* keys, i18n-work/detail.json se banti hain).
 */
const LABEL_KEYS: Record<string, string> = {
  INTERNET: "perm.internet",
  ACCESS_NETWORK_STATE: "perm.access_network_state",
  ACCESS_WIFI_STATE: "perm.access_wifi_state",
  CHANGE_WIFI_STATE: "perm.change_wifi_state",
  CAMERA: "perm.camera",
  RECORD_AUDIO: "perm.record_audio",
  MODIFY_AUDIO_SETTINGS: "perm.modify_audio_settings",
  READ_EXTERNAL_STORAGE: "perm.read_external_storage",
  WRITE_EXTERNAL_STORAGE: "perm.write_external_storage",
  READ_MEDIA_IMAGES: "perm.read_media_images",
  READ_MEDIA_VIDEO: "perm.read_media_video",
  READ_MEDIA_AUDIO: "perm.read_media_audio",
  ACCESS_FINE_LOCATION: "perm.access_fine_location",
  ACCESS_COARSE_LOCATION: "perm.access_coarse_location",
  ACCESS_BACKGROUND_LOCATION: "perm.access_background_location",
  POST_NOTIFICATIONS: "perm.post_notifications",
  VIBRATE: "perm.vibrate",
  WAKE_LOCK: "perm.wake_lock",
  FOREGROUND_SERVICE: "perm.foreground_service",
  FOREGROUND_SERVICE_DATA_SYNC: "perm.foreground_service_data_sync",
  RECEIVE_BOOT_COMPLETED: "perm.receive_boot_completed",
  BLUETOOTH: "perm.bluetooth",
  BLUETOOTH_CONNECT: "perm.bluetooth_connect",
  BLUETOOTH_SCAN: "perm.bluetooth_scan",
  NFC: "perm.nfc",
  READ_CONTACTS: "perm.read_contacts",
  WRITE_CONTACTS: "perm.write_contacts",
  SEND_SMS: "perm.send_sms",
  READ_SMS: "perm.read_sms",
  RECEIVE_SMS: "perm.receive_sms",
  CALL_PHONE: "perm.call_phone",
  READ_PHONE_STATE: "perm.read_phone_state",
  USE_BIOMETRIC: "perm.use_biometric",
  USE_FINGERPRINT: "perm.use_fingerprint",
  SCHEDULE_EXACT_ALARM: "perm.schedule_exact_alarm",
  REQUEST_INSTALL_PACKAGES: "perm.request_install_packages",
  SYSTEM_ALERT_WINDOW: "perm.system_alert_window",
  QUERY_ALL_PACKAGES: "perm.query_all_packages",
  MANAGE_EXTERNAL_STORAGE: "perm.manage_external_storage",
  ACCESS_MEDIA_LOCATION: "perm.access_media_location",
  BODY_SENSORS: "perm.body_sensors",
  ACTIVITY_RECOGNITION: "perm.activity_recognition",
  UWB_RANGING: "perm.uwb_ranging",
  FLASHLIGHT: "perm.flashlight",
  SET_WALLPAPER: "perm.set_wallpaper",
};

/**
 * Chhote permission naam (e.g. "INTERNET") ka aasan label do.
 * `t` useLanguage() se aata hai; sirf caller FdroidDetailClient hai.
 */
export function permissionLabel(
  permission: string,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  const clean = permission.replace(/^android\.permission\./, "");
  const key = LABEL_KEYS[clean];
  if (key) return t(key);
  // Jo na mile: underscores ko space banao, pehla harf bara.
  const pretty = clean.replace(/_/g, " ").toLowerCase();
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}
