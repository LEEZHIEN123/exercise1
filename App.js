import React from 'react';
import { Text, View } from 'react-native';
 import "./global.css"
 
 export default function App() {
  return (
    <SafeAreaView style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ fontSize: 40, fontWeight: 'bold', color: '#123123' }}>Welcome!</Text>
    </SafeAreaView>
  );
}
