// Приём Note On/Off с внешней MIDI-клавиатуры (Web MIDI API)
export class MidiInput {
  static supported() { return typeof navigator !== 'undefined' && !!navigator.requestMIDIAccess; }

  async start({ onNoteOn, onNoteOff }) {
    if (!MidiInput.supported()) throw new Error('Браузер не поддерживает Web MIDI API');
    this.access = await navigator.requestMIDIAccess();
    this.inputs = [...this.access.inputs.values()];
    if (!this.inputs.length) throw new Error('MIDI-клавиатура не подключена');
    this.handler = (e) => {
      const [status, pitch, vel] = e.data;
      const type = status & 0xf0;
      if (type === 0x90 && vel > 0) onNoteOn(pitch, vel, e.timeStamp);
      else if (type === 0x80 || (type === 0x90 && vel === 0)) onNoteOff(pitch, e.timeStamp);
    };
    this.inputs.forEach((i) => { i.onmidimessage = this.handler; });
  }

  stop() { this.inputs?.forEach((i) => { i.onmidimessage = null; }); this.inputs = []; }
}
