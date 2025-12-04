import React, { useEffect, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import { fetchEvents, createEvent, updateEvent, deleteEvent, createReminder } from './api';

function askNotificationPermission(){
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') Notification.requestPermission();
}

function scheduleLocalNotification(event){
  if (!event.reminder_time) return;
  const when = new Date(event.reminder_time).getTime();
  const delay = when - Date.now();
  if (delay <= 0) return;
  setTimeout(() => {
    if (Notification.permission === 'granted'){
      new Notification('Flowy — Lembrete', { body: `${event.title} — ${new Date(event.start_time).toLocaleString()}` });
    } else {
      alert(`Lembrete: ${event.title}`);
    }
  }, delay);
}

export default function CalendarPage({ token, onLogout }){
  const calRef = useRef();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    askNotificationPermission();
    load();
    // eslint-disable-next-line
  }, []);

  async function load(){
    setLoading(true);
    const ev = await fetchEvents(token);
    const mapped = ev.map(e => ({ id: String(e.id), title: e.title, start: e.start_time, end: e.end_time, extendedProps: e }));
    setEvents(mapped);
    // Schedule local notifications for reminders - fetch reminders not implemented in this front; relies on created reminders returned via events extendedProps if available
    setLoading(false);
  }

  async function handleDateSelect(sel){
    const title = prompt('Título do evento:');
    if (!title) return;
    const start = sel.startStr;
    const end = sel.endStr || null;
    const created = await createEvent(token, { title, start_time: start, end_time: end });
    // Ask for reminder minutes
    const minutes = prompt('Enviar lembrete quantos minutos antes? (deixe vazio para nenhum)');
    if (minutes && !isNaN(Number(minutes))){
      const m = Number(minutes);
      const reminder_time = new Date(new Date(start).getTime() - m*60000).toISOString();
      await createReminder(token, { event_id: created.id, reminder_time });
      created.reminder_time = reminder_time;
      scheduleLocalNotification({ ...created, reminder_time });
    }
    setEvents(prev => [...prev, { id:String(created.id), title: created.title, start: created.start_time, end: created.end_time, extendedProps: created }]);
    calRef.current.getApi().unselect();
  }

  async function handleEventClick(clickInfo){
    const id = clickInfo.event.id;
    const choice = prompt("Digite 'e' para editar título, 'd' para deletar");
    if (!choice) return;
    if (choice === 'd'){
      if (!confirm('Confirma remover?')) return;
      await deleteEvent(token, id);
      setEvents(prev => prev.filter(e => e.id !== id));
    } else if (choice === 'e'){
      const newTitle = prompt('Novo título:', clickInfo.event.title);
      if (!newTitle) return;
      const updated = await updateEvent(token, id, { title: newTitle });
      setEvents(prev => prev.map(e => e.id === id ? { ...e, title: updated.title } : e));
    }
  }

  return (
    <div className='calendar-app'>
      <header>
        <h1>Flowy — Calendar</h1>
        <div>
          <button onClick={onLogout}>Sair</button>
        </div>
      </header>
      {loading && <div>Carregando...</div>}
      <FullCalendar
        ref={calRef}
        plugins={[ dayGridPlugin, timeGridPlugin, interactionPlugin ]}
        initialView='dayGridMonth'
        selectable={true}
        select={handleDateSelect}
        events={events}
        eventClick={handleEventClick}
        height='auto'
      />
    </div>
  );
}
