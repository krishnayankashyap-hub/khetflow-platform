import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Toasts } from '../../shared/ui/kit.jsx';
import Splash from '../../shared/ui/Splash.jsx';
import Auth from './Auth.jsx';
import Desk from './Desk.jsx';
import { auth } from './firebase/config';

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return <>{user === undefined ? <Splash /> : user ? <Desk key={user.uid} user={user} /> : <Auth />}<Toasts /></>;
}
