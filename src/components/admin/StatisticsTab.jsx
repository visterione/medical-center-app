import React from 'react';
import { UserStatistics } from '../statistics/UserStatistics';

export const StatisticsTab = ({ session }) => {
  return <UserStatistics session={session} />;
};
