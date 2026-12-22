// Waiting for something on screen: one second is too short when all test files run side by side.
import { configure } from '@testing-library/react-native';

configure({ asyncUtilTimeout: 4000 });
