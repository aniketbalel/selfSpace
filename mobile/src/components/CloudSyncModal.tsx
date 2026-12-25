import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import { Cloud, Copy, QrCode, RefreshCw, Unlink, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { decodeConnectHash, encodeConnectHash } from '../lib/helpers';
import { PERSONAL_SUPABASE_SQL } from '../lib/supabaseSchema';
import { ThemedConfirmModal } from './ThemedSheet';

interface CloudSyncModalProps {
  visible: boolean;
  onClose: () => void;
}

export function CloudSyncModal({ visible, onClose }: CloudSyncModalProps) {
  const {
    isCloud,
    cloudConfig,
    online,
    syncing,
    syncError,
    pendingOutboxCount,
    palette,
    connectCloud,
    disconnectCloud,
    refreshWorkspace,
    flushOutbox,
    toast,
  } = useTaskChat();

  const insets = useSafeAreaInsets();
  const [url, setUrl] = useState(cloudConfig?.url || '');
  const [anonKey, setAnonKey] = useState(cloudConfig?.anonKey || '');
  const [bucket, setBucket] = useState(cloudConfig?.bucket || 'taskchat-media');
  const [migrateLocal, setMigrateLocal] = useState(true);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  useEffect(() => {
    if (visible) {
      setUrl(cloudConfig?.url || '');
      setAnonKey(cloudConfig?.anonKey || '');
      setBucket(cloudConfig?.bucket || 'taskchat-media');
    } else {
      setScanning(false);
      setShowQr(false);
    }
  }, [visible, cloudConfig]);

  async function handleConnect() {
    if (!url.trim() || !anonKey.trim()) {
      toast('Enter Supabase URL and Anon Key');
      return;
    }
    setBusy(true);
    try {
      await connectCloud({
        url: url.trim(),
        anonKey: anonKey.trim(),
        bucket: bucket.trim() || 'taskchat-media',
        migrateLocal,
      });
      onClose();
    } catch (err: any) {
      toast(String(err?.message || 'Connection failed'));
    } finally {
      setBusy(false);
    }
  }

  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  function handleDisconnect() {
    setConfirmDisconnect(true);
  }

  async function handleStartScan() {
    if (!camPerm?.granted) {
      const res = await requestCamPerm();
      if (!res.granted) {
        toast('Camera permission required for QR scan');
        return;
      }
    }
    setScanning(true);
  }

  function handleBarcode({ data }: { data: string }) {
    const parsed = decodeConnectHash(data);
    if (!parsed) return;
    setScanning(false);
    setUrl(parsed.url);
    setAnonKey(parsed.anonKey);
    setBucket(parsed.bucket);
    toast('Pairing QR loaded — tap Connect');
  }

  async function copySql() {
    await Clipboard.setStringAsync(PERSONAL_SUPABASE_SQL);
    toast('Setup SQL copied to clipboard');
  }

  async function copyPairingCode() {
    if (!pairPayload) return;
    await Clipboard.setStringAsync(pairPayload);
    toast('Pairing code copied');
  }

  const pairPayload = cloudConfig ? `taskchat://pair${encodeConnectHash(cloudConfig)}` : '';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior="padding"
        className="flex-1 bg-black/65 justify-end"
      >
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="rounded-t-3xl max-h-[92%]"
        >
          <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-500/20">
            <View className="flex-row items-center gap-2">
              <Cloud size={18} color={palette.accent} />
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Supabase Cloud Sync
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>

          {scanning ? (
            <View className="p-4 items-center">
              <View className="w-full h-72 rounded-2xl overflow-hidden bg-black mb-3">
                <CameraView
                  style={{ flex: 1 }}
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={handleBarcode}
                />
              </View>
              <Text style={{ color: palette.textSecondary }} className="text-xs mb-3 text-center">
                Scan the Cloud Sync QR code from TaskChat Web or another phone
              </Text>
              <Pressable
                onPress={() => setScanning(false)}
                style={{ backgroundColor: palette.bgActive }}
                className="px-6 py-2.5 rounded-xl"
              >
                <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                  Cancel Scan
                </Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView className="p-4" keyboardShouldPersistTaps="handled">
              {isCloud && cloudConfig ? (
                <View
                  style={{
                    backgroundColor: 'rgba(16,185,129,0.12)',
                    borderColor: 'rgba(16,185,129,0.35)',
                    borderWidth: 1,
                  }}
                  className="p-3.5 rounded-2xl mb-4"
                >
                  <Text style={{ color: palette.fgEmerald }} className="text-xs font-bold uppercase">
                    {online ? 'Connected (Realtime Live)' : 'Offline (Cached)'}
                  </Text>
                  <Text style={{ color: palette.textPrimary }} className="text-xs mt-1" numberOfLines={1}>
                    {cloudConfig.url}
                  </Text>
                  <Text style={{ color: palette.textSecondary }} className="text-[11px] mt-0.5">
                    Bucket: {cloudConfig.bucket}
                    {pendingOutboxCount > 0 ? ` · ${pendingOutboxCount} queued offline` : ''}
                  </Text>
                  {syncError ? (
                    <Text className="text-rose-400 text-[11px] mt-1">{syncError}</Text>
                  ) : null}

                  <View className="flex-row gap-2 mt-3">
                    <Pressable
                      onPress={async () => {
                        await flushOutbox();
                        await refreshWorkspace();
                        toast('Cloud synced');
                      }}
                      disabled={syncing}
                      className="flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600"
                    >
                      <RefreshCw size={14} color="#fff" />
                      <Text className="text-white text-xs font-bold">
                        {syncing ? 'Syncing…' : 'Sync Now'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setShowQr((v) => !v)}
                      style={{ backgroundColor: palette.bgActive }}
                      className="px-3 py-2 rounded-xl flex-row items-center gap-1"
                    >
                      <QrCode size={14} color={palette.textPrimary} />
                      <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                        QR
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleDisconnect}
                      className="px-3 py-2 rounded-xl bg-rose-500/20 flex-row items-center gap-1"
                    >
                      <Unlink size={14} color="#fb7185" />
                    </Pressable>
                  </View>

                  {showQr && pairPayload ? (
                    <View className="items-center mt-4 p-4 rounded-xl bg-white">
                      <QRCode value={pairPayload} size={170} />
                      <Text className="text-slate-700 text-[11px] font-semibold mt-2 text-center">
                        Scan in TaskChat Mobile to pair instantly
                      </Text>
                      <Pressable
                        onPress={copyPairingCode}
                        className="mt-2.5 px-3.5 py-1.5 rounded-lg bg-emerald-600"
                      >
                        <Text className="text-white text-[11px] font-bold">Copy Pairing Code</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View className="flex-row gap-2 mb-4">
                <Pressable
                  onPress={handleStartScan}
                  style={{ backgroundColor: palette.bgActive }}
                  className="flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl"
                >
                  <QrCode size={16} color={palette.accent} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                    Scan Pairing QR
                  </Text>
                </Pressable>
                <Pressable
                  onPress={copySql}
                  style={{ backgroundColor: palette.bgActive }}
                  className="flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl"
                >
                  <Copy size={15} color={palette.fgSky} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                    Copy Setup SQL
                  </Text>
                </Pressable>
              </View>

              <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1">
                Supabase Project URL
              </Text>
              <TextInput
                value={url}
                onChangeText={setUrl}
                placeholder="https://xxxx.supabase.co"
                placeholderTextColor={palette.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={{
                  backgroundColor: palette.bgInputField,
                  color: palette.textPrimary,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="rounded-xl px-3 py-2.5 text-sm mb-3"
              />

              <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1">
                Supabase Anon Public Key
              </Text>
              <TextInput
                value={anonKey}
                onChangeText={setAnonKey}
                placeholder="eyJhbGciOi..."
                placeholderTextColor={palette.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={{
                  backgroundColor: palette.bgInputField,
                  color: palette.textPrimary,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="rounded-xl px-3 py-2.5 text-sm mb-3"
              />

              <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1">
                Storage Bucket
              </Text>
              <TextInput
                value={bucket}
                onChangeText={setBucket}
                placeholder="taskchat-media"
                placeholderTextColor={palette.textMuted}
                autoCapitalize="none"
                style={{
                  backgroundColor: palette.bgInputField,
                  color: palette.textPrimary,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="rounded-xl px-3 py-2.5 text-sm mb-3"
              />

              <View
                style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="flex-row items-center justify-between p-3 rounded-xl mb-4"
              >
                <View className="flex-1 pr-2">
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                    Upload local tasks to Cloud
                  </Text>
                  <Text style={{ color: palette.textMuted }} className="text-[10px]">
                    Migrates local projects, voice notes, photos & prefs once.
                  </Text>
                </View>
                <Switch
                  value={migrateLocal}
                  onValueChange={setMigrateLocal}
                  trackColor={{ false: '#475569', true: '#10b981' }}
                  thumbColor="#fff"
                />
              </View>

              <Pressable
                onPress={handleConnect}
                disabled={busy}
                style={{ backgroundColor: palette.accent }}
                className="py-3.5 rounded-xl items-center justify-center flex-row gap-2 mb-8"
              >
                {busy ? <ActivityIndicator size="small" color="#fff" /> : null}
                <Text className="text-white text-sm font-bold">
                  {busy ? 'Connecting…' : isCloud ? 'Update Cloud Connection' : 'Connect to Supabase'}
                </Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
      <ThemedConfirmModal
        visible={confirmDisconnect}
        palette={palette}
        title="Disconnect Cloud?"
        message="Switches back to your device-only Local SQLite workspace. Cloud data stays safe in Supabase."
        confirmLabel="Disconnect"
        danger
        onCancel={() => setConfirmDisconnect(false)}
        onConfirm={async () => {
          setConfirmDisconnect(false);
          await disconnectCloud();
          onClose();
        }}
      />
    </Modal>
  );
}
