import { useWindowDimensions } from 'react-native';

/** True at accessibility text sizes, where two columns would cut words and amounts. */
export const useLargeText = () => useWindowDimensions().fontScale > 1.4;
