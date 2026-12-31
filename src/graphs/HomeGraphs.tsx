import { useMemo } from 'react';
import { useDashboard } from '../dashboard/store';
import { Section } from '../dashboard/RowList';
import { ErrorBoundary } from '../components/ErrorBoundary';
import type { HomeModel } from '../home/model';
import { Openings, RoomRanges } from './lists';
import { doorsOf, roomsOf } from './things';
import './graphs.css';

/** Under the rooms of a device page: Climate says how warm each room was, Security when doors stood open. */
export function HomeGraphs({ model, tab, only }: { model: HomeModel; tab: string; only: string | null }) {
  const { openSheet } = useDashboard();
  const things = useMemo(() => (tab === 'climate' ? roomsOf(model, only) : doorsOf(model, only)), [model, tab, only]);
  // One room says nothing a thermostat's own line does not.
  if (things.length < (tab === 'climate' ? 2 : 1)) return null;
  return (
    <div className="sg-below">
      <Section title={tab === 'climate' ? 'Rooms today' : 'Doors and windows, last 24 hours'}>
        <ErrorBoundary fallback={<p className="sh-quiet">This graph cannot be shown.</p>}>
          <div className="sg">{tab === 'climate' ? <RoomRanges rooms={things} onOpen={openSheet} /> : <Openings doors={things} onOpen={openSheet} />}</div>
        </ErrorBoundary>
      </Section>
    </div>
  );
}
