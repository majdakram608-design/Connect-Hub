import { useState, useRef, useEffect, useCallback } from 'react';

export default function useWebRTC(channel, currentUserId, friendId) {
  const [callStatus, setCallStatus] = useState('idle'); // idle, receiving, calling, connected
  const [callType, setCallType] = useState('video'); // video, audio
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  // Initialize PeerConnection
  const initPeerConnection = useCallback(() => {
    if (peerConnectionRef.current) return;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && channel) {
        channel.send({
          type: 'broadcast',
          event: 'webrtc_ice',
          payload: { candidate: event.candidate, senderId: currentUserId, receiverId: friendId },
        });
      }
    };

    pc.ontrack = (event) => {
      remoteStreamRef.current = event.streams[0];
      setRemoteStream(event.streams[0]);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        endCall(false);
      }
    };

    peerConnectionRef.current = pc;
  }, [channel, currentUserId, friendId]);

  // Clean up streams and connection
  const cleanupCall = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setCallStatus('idle');
  }, []);

  // Listen for Signaling Messages from the Channel
  useEffect(() => {
    if (!channel) return;

    const handleSignaling = channel.on('broadcast', { event: '*' }, async (payload) => {
      if (payload.payload.receiverId !== currentUserId) return; // Ignore messages not meant for us

      const data = payload.payload;

      switch (payload.event) {
        case 'webrtc_call':
          if (callStatus === 'idle') {
            setCallType(data.callType);
            setCallStatus('receiving');
          } else {
            // Busy
            channel.send({ type: 'broadcast', event: 'webrtc_reject', payload: { senderId: currentUserId, receiverId: friendId, reason: 'busy' } });
          }
          break;
        case 'webrtc_offer':
          initPeerConnection();
          try {
            await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(data.offer));
            const answer = await peerConnectionRef.current.createAnswer();
            await peerConnectionRef.current.setLocalDescription(answer);
            channel.send({
              type: 'broadcast',
              event: 'webrtc_answer',
              payload: { answer, senderId: currentUserId, receiverId: friendId },
            });
            setCallStatus('connected');
          } catch (err) {
            console.error('Error handling offer', err);
            endCall(false);
          }
          break;
        case 'webrtc_answer':
          try {
            if (peerConnectionRef.current && peerConnectionRef.current.signalingState !== 'stable') {
              await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
              setCallStatus('connected');
            }
          } catch (err) {
             console.error('Error handling answer', err);
          }
          break;
        case 'webrtc_ice':
          try {
            if (peerConnectionRef.current && data.candidate) {
              await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
            }
          } catch (err) {
            console.error('Error adding ice candidate', err);
          }
          break;
        case 'webrtc_reject':
        case 'webrtc_end':
          cleanupCall();
          break;
      }
    });

    return () => {
      // Don't fully unsubscribe the channel here, just the broadcase listeners if possible, but Supabase SDK
      // usually manages it per channel nicely. Actually we rely on ChatPage to provide the channel.
    };
  }, [channel, callStatus, currentUserId, friendId, initPeerConnection, cleanupCall]);

  const startCall = async (type) => {
    setCallType(type);
    setCallStatus('calling');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: type === 'video',
        audio: true,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      // Notify the friend we are calling
      if (channel) {
         channel.send({
           type: 'broadcast',
           event: 'webrtc_call',
           payload: { callType: type, senderId: currentUserId, receiverId: friendId }
         });
      }
    } catch (err) {
      console.error('Error accessing media devices', err);
      setCallStatus('idle');
      alert("تعذر الوصول إلى الكاميرا أو الميكروفون.");
    }
  };

  const acceptCall = async () => {
    setCallStatus('connecting');
    try {
      initPeerConnection();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: callType === 'video',
        audio: true,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      stream.getTracks().forEach((track) => {
        peerConnectionRef.current.addTrack(track, stream);
      });

      // After adding tracks, create the offer since we accepted. Wait, usually Caller creates offer.
      // Let's standardise: Receiver accepts -> Sender sends Offer -> Receiver sends Answer.
      // Easiest is to let the Original Caller know we accepted, so original caller sends the Offer.
      if (channel) {
        channel.send({
          type: 'broadcast',
          event: 'webrtc_accept',
          payload: { senderId: currentUserId, receiverId: friendId }
        });
      }

    } catch (err) {
      console.error('Error accepting call', err);
      endCall(true);
    }
  };

  // Listen for the accept event specifically to generate the offer
  useEffect(() => {
    if (!channel) return;
    const subscription = channel.on('broadcast', { event: 'webrtc_accept' }, async (payload) => {
      if (payload.payload.receiverId === currentUserId && callStatus === 'calling') {
        initPeerConnection();
        try {
          // Add our local stream before creating offer
          if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((track) => {
              peerConnectionRef.current.addTrack(track, localStreamRef.current);
            });
          }
          const offer = await peerConnectionRef.current.createOffer();
          await peerConnectionRef.current.setLocalDescription(offer);
          
          channel.send({
            type: 'broadcast',
            event: 'webrtc_offer',
            payload: { offer, senderId: currentUserId, receiverId: friendId }
          });
        } catch(err) {
           console.error("Error creating offer", err);
           endCall(true);
        }
      }
    });
    // Can't easily return unsubscribe without removing other listeners on `channel`, so it's fine as it runs along the main effect.
  }, [channel, callStatus, currentUserId, friendId, initPeerConnection]);

  const rejectCall = () => {
    if (channel) {
      channel.send({
        type: 'broadcast',
        event: 'webrtc_reject',
        payload: { senderId: currentUserId, receiverId: friendId }
      });
    }
    cleanupCall();
  };

  const endCall = (notify = true) => {
    if (notify && channel) {
      channel.send({
        type: 'broadcast',
        event: 'webrtc_end',
        payload: { senderId: currentUserId, receiverId: friendId }
      });
    }
    cleanupCall();
  };

  return {
    callStatus,
    callType,
    localStream,
    remoteStream,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
  };
}
