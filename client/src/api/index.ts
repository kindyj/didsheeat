import { Platform } from 'react-native';

import { createApi } from './request';

// The website calls the origin it was loaded from. The iPhone app has no origin.
const default_base_url = Platform.OS === 'web' ? '' : 'https://didsheeat.com';

export const api = createApi(process.env.EXPO_PUBLIC_API_URL ?? default_base_url);
