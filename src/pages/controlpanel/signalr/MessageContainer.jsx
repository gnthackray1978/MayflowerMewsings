import React, { useEffect, useRef, useState } from 'react';

export default function MessageContainer({ messages = [], clearClicked }) {
    const [announcements, setAnnouncements] = useState(true);
    const [refreshes, setRefreshes] = useState(false);
    const [operations, setOperations] = useState(true);
    const consoleRef = useRef(null);
    const follow = useRef(true);
    const visible = messages.filter(message => message.msgType === 'error'
        || (message.msgType === 'announce' && announcements)
        || (message.msgType === 'refresh' && refreshes)
        || (['crud', 'success'].includes(message.msgType) && operations));
    useEffect(() => {
        if (follow.current && consoleRef.current) consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }, [messages, announcements, refreshes, operations]);
    return <div className="message-container">
        <div className="cp-feedback-filters" role="group" aria-label="Feedback filters">
            <label><input type="checkbox" checked={announcements} onChange={event => setAnnouncements(event.target.checked)} />Announcements</label>
            <label><input type="checkbox" checked={refreshes} onChange={event => setRefreshes(event.target.checked)} />Refreshes</label>
            <label><input type="checkbox" checked={operations} onChange={event => setOperations(event.target.checked)} />Operations</label>
            <button type="button" onClick={clearClicked}>Clear</button>
        </div>
        <div className="cp-console" ref={consoleRef} role="log" aria-label="Operation feedback" aria-live="polite"
            tabIndex={0} onScroll={event => {
                const box = event.currentTarget;
                follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
            }}>
            {visible.map((message, index) => <div key={index} className={message.msgType === 'error' ? 'cp-console-error' : ''}>{message.message}</div>)}
        </div>
    </div>;
}
