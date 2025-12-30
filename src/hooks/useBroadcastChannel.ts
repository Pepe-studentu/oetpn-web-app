import { useEffect, useRef, useCallback } from 'react';

/**
 * Network message format for inter-tab communication
 */
export interface NetworkMessage {
  sourceNet: string;
  targetNet: string;
  targetPlace: string;
  dataType: 'integer' | 'float' | 'string' | 'boolean' | 'car' | 'fuzzy';
  data: any;
  timestamp: number;
}

interface UseBroadcastChannelOptions {
  myNetId: string;
  onMessageReceived: (message: NetworkMessage) => void;
}

/**
 * Hook for managing BroadcastChannel communication between browser tabs
 * Each tab runs an independent instance of the app with its own Net ID
 */
export function useBroadcastChannel({
  myNetId,
  onMessageReceived,
}: UseBroadcastChannelOptions) {
  const channelRef = useRef<BroadcastChannel | null>(null);

  // Initialize channel when myNetId changes
  useEffect(() => {
    // Don't create channel if netId is not set
    if (!myNetId || myNetId.trim() === '') {
      return;
    }

    // Create BroadcastChannel with fixed name
    const channel = new BroadcastChannel('oetpn-channel');
    channelRef.current = channel;

    // Listen for messages
    channel.onmessage = (event) => {
      const msg: NetworkMessage = event.data;

      // Only process messages targeted at this net
      if (msg.targetNet === myNetId) {
        onMessageReceived(msg);
      }
    };

    console.log(`[BroadcastChannel] Joined as "${myNetId}"`);

    // Cleanup on unmount or netId change
    return () => {
      channel.close();
      channelRef.current = null;
      console.log(`[BroadcastChannel] Left "${myNetId}"`);
    };
  }, [myNetId, onMessageReceived]);

  // Send message function
  const sendMessage = useCallback(
    (message: Omit<NetworkMessage, 'sourceNet' | 'timestamp'>) => {
      if (!channelRef.current || !myNetId) {
        console.warn('[BroadcastChannel] Cannot send: channel not initialized');
        return;
      }

      const fullMessage: NetworkMessage = {
        ...message,
        sourceNet: myNetId,
        timestamp: Date.now(),
      };

      channelRef.current.postMessage(fullMessage);
      console.log(
        `[BroadcastChannel] Sent to "${message.targetNet}":`,
        message
      );
    },
    [myNetId]
  );

  return {
    sendMessage,
    isConnected: channelRef.current !== null && myNetId.trim() !== '',
  };
}
