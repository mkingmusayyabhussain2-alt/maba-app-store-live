/**
 * Android permissions ke aasan Roman Urdu naam.
 * Manifest mein "android.permission.INTERNET" aata hai — yahan sirf
 * chhota naam (e.g. "INTERNET") aata hai; jo na mile usay saaf kar
 * ke waisa hi dikhao.
 */
const LABELS: Record<string, string> = {
  INTERNET: "Internet",
  ACCESS_NETWORK_STATE: "Network ki haalat",
  ACCESS_WIFI_STATE: "Wi-Fi ki haalat",
  CHANGE_WIFI_STATE: "Wi-Fi badalna",
  CAMERA: "Camera",
  RECORD_AUDIO: "Microphone",
  MODIFY_AUDIO_SETTINGS: "Audio settings",
  READ_EXTERNAL_STORAGE: "Storage parhna",
  WRITE_EXTERNAL_STORAGE: "Storage likhna",
  READ_MEDIA_IMAGES: "Photos parhna",
  READ_MEDIA_VIDEO: "Videos parhna",
  READ_MEDIA_AUDIO: "Audio parhna",
  ACCESS_FINE_LOCATION: "Location (exact)",
  ACCESS_COARSE_LOCATION: "Location (taqreeban)",
  ACCESS_BACKGROUND_LOCATION: "Background location",
  POST_NOTIFICATIONS: "Notifications",
  VIBRATE: "Vibration",
  WAKE_LOCK: "Phone ko jaagta rakhna",
  FOREGROUND_SERVICE: "Background service",
  FOREGROUND_SERVICE_DATA_SYNC: "Background sync",
  RECEIVE_BOOT_COMPLETED: "Phone on hote hi chalna",
  BLUETOOTH: "Bluetooth",
  BLUETOOTH_CONNECT: "Bluetooth connect",
  BLUETOOTH_SCAN: "Bluetooth scan",
  NFC: "NFC",
  READ_CONTACTS: "Contacts parhna",
  WRITE_CONTACTS: "Contacts likhna",
  SEND_SMS: "SMS bhejna",
  READ_SMS: "SMS parhna",
  RECEIVE_SMS: "SMS milna",
  CALL_PHONE: "Call karna",
  READ_PHONE_STATE: "Phone ki haalat",
  USE_BIOMETRIC: "Fingerprint / Face",
  USE_FINGERPRINT: "Fingerprint",
  SCHEDULE_EXACT_ALARM: "Exact alarm",
  REQUEST_INSTALL_PACKAGES: "Apps install karna",
  SYSTEM_ALERT_WINDOW: "Dosri apps ke upar dikhana",
  QUERY_ALL_PACKAGES: "Installed apps dekhna",
  MANAGE_EXTERNAL_STORAGE: "Poori storage",
  ACCESS_MEDIA_LOCATION: "Photos ki location",
  BODY_SENSORS: "Sensors",
  ACTIVITY_RECOGNITION: "Activity pehchanna",
  UWB_RANGING: "UWB ranging",
  FLASHLIGHT: "Flashlight",
  SET_WALLPAPER: "Wallpaper lagana",
};

/** Chhote permission naam (e.g. "INTERNET") ka aasan label do. */
export function permissionLabel(permission: string): string {
  const clean = permission.replace(/^android\.permission\./, "");
  if (LABELS[clean]) return LABELS[clean];
  // Jo na mile: underscores ko space banao, pehla harf bara.
  const pretty = clean.replace(/_/g, " ").toLowerCase();
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}
