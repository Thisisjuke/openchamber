import React from 'react';

export const SidebarContentMeasureContext: React.Context<React.RefCallback<HTMLDivElement> | null> = React.createContext<React.RefCallback<HTMLDivElement> | null>(null);
