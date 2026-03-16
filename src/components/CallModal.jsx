import { useEffect, useRef } from 'react';

export default function CallModal({ callStatus, callType, friendName, localStream, remoteStream, acceptCall, rejectCall, endCall }) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  if (callStatus === 'idle') return null;

  return (
    <div id="call-modal" className="modal-overlay">
      <div className="glass-card call-card">
        {callStatus === 'receiving' && (
          <>
            <h3 id="call-status">مكالمة {callType === 'video' ? 'فيديو' : 'صوتية'} واردة...</h3>
            <p id="call-peer-name">{friendName}</p>
            <div className="call-controls">
              <button className="btn-call-accept" id="btn-accept-call" onClick={acceptCall}>
                <i className="fa-solid fa-phone"></i> قبول
              </button>
              <button className="btn-call-reject" id="btn-reject-call" onClick={rejectCall}>
                <i className="fa-solid fa-phone-slash"></i> رفض
              </button>
            </div>
          </>
        )}

        {callStatus === 'calling' && (
          <>
            <h3 id="call-status">جاري الاتصال...</h3>
            <p id="call-peer-name">{friendName}</p>
            <div className="call-controls">
              <button className="btn-call-end" id="btn-end-call" onClick={() => endCall(true)}>
                <i className="fa-solid fa-phone-slash"></i> إلغاء
              </button>
            </div>
          </>
        )}

        {(callStatus === 'connected' || callStatus === 'connecting') && (
          <>
            <h3 id="call-status">{callStatus === 'connecting' ? 'جاري التوصيل...' : 'متصل'}</h3>
            <p id="call-peer-name">{friendName}</p>
            
            <div className={`video-container ${(callType === 'video' && localStream) ? '' : 'hidden'}`} id="video-container">
              <video ref={remoteVideoRef} id="remote-video" autoPlay playsInline></video>
              <video ref={localVideoRef} id="local-video" autoPlay playsInline muted></video>
            </div>

            {callType === 'audio' && (
               <div style={{ margin: '2rem 0' }}>
                 {/* Hidden audio elements to still play the sound */}
                 <audio ref={remoteVideoRef} autoPlay playsInline></audio>
                 <audio ref={localVideoRef} autoPlay playsInline muted></audio>
                 <div className="avatar" style={{ margin: '0 auto', width: '100px', height: '100px', fontSize: '3rem' }}>
                    {friendName?.charAt(0).toUpperCase()}
                 </div>
               </div>
            )}
            
            <div className="call-controls">
              <button className="btn-call-end" style={{ display: 'block' }} id="btn-end-call" onClick={() => endCall(true)}>
                <i className="fa-solid fa-phone-slash"></i> إنهاء المكالمة
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
