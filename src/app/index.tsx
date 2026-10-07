import { Redirect } from 'expo-router';

// Temporary: until auth exists (Step 4), open the component gallery.
export default function Index() {
  return <Redirect href="/ui" />;
}
