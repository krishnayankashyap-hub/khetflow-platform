// The farmer turned voice on at the login page. After logging in, it goes on in the app without another tap.
let on = false;
export const keepVoice = (value) => { on = value; };
export const takeVoice = () => { const was = on; on = false; return was; };
