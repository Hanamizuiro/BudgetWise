import React from 'react';
import { View } from 'react-native';
import Map from './Map';

export default function HomeScreen() {
  return (
    <View style={{ flex: 1 }}>
      <Map />
    </View>
  );
}