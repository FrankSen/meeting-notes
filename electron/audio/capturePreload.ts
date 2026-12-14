import { contextBridge, ipcRenderer } from 'electron';

const CMD_CH = 'mn-audio-capture:cmd';
const EVT_CH = 'mn-audio-capture:evt';

contextBridge.exposeInMainWorld('meetingCapture', {
  onCommand: (cb: (cmd: unknown) => void) => {
    ipcRenderer.on(CMD_CH, (_ev, cmd) => cb(cmd));
  },
  emit: (payload: unknown) => {
    ipcRenderer.send(EVT_CH, payload);
  },
});
