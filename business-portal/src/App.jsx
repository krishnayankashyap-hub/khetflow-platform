import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Loading, Toasts } from '../../shared/ui/kit.jsx';
import Auth from './Auth.jsx';
import Desk from './Desk.jsx';
import { auth } from './firebase/config';

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return <>{user === undefined ? <Loading /> : user ? <Desk key={user.uid} user={user} /> : <Auth />}<Toasts /></>;
}
