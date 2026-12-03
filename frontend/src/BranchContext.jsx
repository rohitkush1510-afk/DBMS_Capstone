import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const BranchContext = createContext({
  branchId: '',
  branches: [],
  setBranchId: () => {},
});

export function BranchProvider({ children }) {
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchIdState] = useState(
    () => new URLSearchParams(window.location.search).get('branch') || '');

  const setBranchId = value => {
    setBranchIdState(value);
    const url = new URL(window.location.href);
    if (value) url.searchParams.set('branch', value);
    else url.searchParams.delete('branch');
    window.history.replaceState({}, '', url);
  };

  useEffect(() => {
    api.get('/branches').then(r => setBranches(r.data)).catch(() => setBranches([]));
  }, []);

  return (
    <BranchContext.Provider value={{ branchId, branches, setBranchId }}>
      {children}
    </BranchContext.Provider>
  );
}

export const useBranch = () => useContext(BranchContext);
