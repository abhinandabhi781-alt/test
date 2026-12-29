const express = require('express');
const fs = require('fs');
const path = require('path');

const router = express.Router();

router.use(express.json());
router.use(express.urlencoded({ extended: true }));

const indexPath = path.join(__dirname, '../data/index.json');
const dataDir = path.join(__dirname, '../data');

router.get('/search', (req, res) => {
    const { q } = req.query;

    if (!q || typeof q !== 'string' || q.trim() === '') {
        return res.status(400).json({ message: 'Search query q is required' });
    }

    const search = q.trim().toLowerCase();

    fs.readFile(indexPath, 'utf-8', (err, data) => {
        if (err) {
            return res.status(500).json({ message: 'Error reading index file' });
        }

        let notes;
        try {
            notes = JSON.parse(data);
        } catch (parseErr) {
            return res.status(500).json({ message: 'Error parsing index file' });
        }

        const result = [];

        if (notes.length === 0) {
            return res.status(200).json(result);
        }

        let completed = 0;
        let hasError = false;

        notes.forEach((item) => {
            const contentPath = path.join(dataDir, `${item.id}.txt`);
            fs.readFile(contentPath, 'utf-8', (fileErr, content) => {
                if (hasError) {
                    return;
                }
                if (fileErr) {
                    hasError = true;
                    return res.status(500).json({ message: 'Error reading content file' });
                }

                const matchTitle = item.title.toLowerCase().includes(search);
                const matchContent = content.toLowerCase().includes(search);
                const matchTag = item.tags.filter((tag) => tag.toLowerCase().includes(search)).length > 0;

                if (matchTitle || matchContent || matchTag) {
                    result.push({
                        id: item.id,
                        title: item.title,
                        description: item.description,
                        content: content,
                        tags: item.tags,
                        isPinned: item.isPinned,
                        isArchived: item.isArchived
                    });
                }

                completed++;
                if (completed === notes.length) {
                    res.status(200).json(result);
                }
            });
        });
    });
});

router.get('/', (req, res) => {
    fs.readFile(indexPath, 'utf-8', (err, data) => {
        if (err) {
            return res.status(500).json({ message: 'Error reading index file' });
        }

        try {
            const notes = JSON.parse(data);
            res.status(200).json(notes);
        } catch (parseErr) {
            res.status(500).json({ message: 'Error parsing index file' });
        }
    });
});

router.get('/:id', (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid note id' });
    }

    fs.readFile(indexPath, 'utf-8', (err, data) => {
        if (err) {
            return res.status(500).json({ message: 'Error reading index file' });
        }

        let notes;
        try {
            notes = JSON.parse(data);
        } catch (parseErr) {
            return res.status(500).json({ message: 'Error parsing index file' });
        }

        const note = notes.find((item) => item.id === id);

        if (!note) {
            return res.status(404).json({ message: 'Note not found' });
        }

        const contentPath = path.join(dataDir, `${id}.txt`);
        fs.readFile(contentPath, 'utf-8', (fileErr, content) => {
            if (fileErr) {
                return res.status(500).json({ message: 'Error reading content file' });
            }

            res.status(200).json({
                id: note.id,
                title: note.title,
                description: note.description,
                content: content,
                tags: note.tags,
                isPinned: note.isPinned,
                isArchived: note.isArchived
            });
        });
    });
});

router.post('/', (req, res) => {
    const { title, content, description, tags, isPinned, isArchived } = req.body || {};

    if (typeof title !== 'string' || title.trim() === '') {
        return res.status(400).json({ message: 'Title is required' });
    }

    if (typeof content !== 'string' || content.trim() === '') {
        return res.status(400).json({ message: 'Content is required' });
    }

    if (title.trim().length > 100) {
        return res.status(409).json({ message: 'Title must not exceed 100 characters' });
    }

    let noteTags = [];
    if (tags !== undefined) {
        if (!Array.isArray(tags)) {
            return res.status(400).json({ message: 'Tags must be an array' });
        }
        for (let i = 0; i < tags.length; i++) {
            if (typeof tags[i] !== 'string' || tags[i].trim() === '') {
                return res.status(400).json({ message: 'Each tag must be a non-empty string' });
            }
            noteTags.push(tags[i].trim());
        }
        if (noteTags.length > 5) {
            return res.status(409).json({ message: 'A note can have at most 5 tags' });
        }
    }

    if (description !== undefined && typeof description !== 'string') {
        return res.status(400).json({ message: 'Description must be a string' });
    }

    if (isPinned !== undefined && typeof isPinned !== 'boolean') {
        return res.status(400).json({ message: 'isPinned must be true or false' });
    }

    if (isArchived !== undefined && typeof isArchived !== 'boolean') {
        return res.status(400).json({ message: 'isArchived must be true or false' });
    }

    fs.readFile(indexPath, 'utf-8', (err, data) => {
        if (err) {
            return res.status(500).json({ message: 'Error reading index file' });
        }

        let notes;
        try {
            notes = JSON.parse(data);
        } catch (parseErr) {
            return res.status(500).json({ message: 'Error parsing index file' });
        }

        const newId = notes.length > 0 ? Math.max(...notes.map((item) => item.id)) + 1 : 1;
        const cleanTitle = title.trim();
        const cleanContent = content.trim();

        const newNote = {
            id: newId,
            title: cleanTitle,
            description: description !== undefined ? description.trim() : cleanContent.slice(0, 100),
            tags: noteTags,
            isPinned: isPinned !== undefined ? isPinned : false,
            isArchived: isArchived !== undefined ? isArchived : false
        };

        const contentPath = path.join(dataDir, `${newId}.txt`);

        fs.writeFile(contentPath, cleanContent, 'utf-8', (writeContentErr) => {
            if (writeContentErr) {
                return res.status(500).json({ message: 'Error writing content file' });
            }

            notes.push(newNote);

            fs.writeFile(indexPath, JSON.stringify(notes, null, 2), 'utf-8', (writeIndexErr) => {
                if (writeIndexErr) {
                    return res.status(500).json({ message: 'Error writing index file' });
                }

                res.status(201).json({
                    id: newNote.id,
                    title: newNote.title,
                    description: newNote.description,
                    content: cleanContent,
                    tags: newNote.tags,
                    isPinned: newNote.isPinned,
                    isArchived: newNote.isArchived
                });
            });
        });
    });
});

router.put('/:id', (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid note id' });
    }

    const { title, content, description, tags, isPinned, isArchived } = req.body || {};

    if (
        title === undefined &&
        content === undefined &&
        description === undefined &&
        tags === undefined &&
        isPinned === undefined &&
        isArchived === undefined
    ) {
        return res.status(400).json({ message: 'Provide at least one field to update' });
    }

    if (title !== undefined) {
        if (typeof title !== 'string' || title.trim() === '') {
            return res.status(400).json({ message: 'Title must be a non-empty string' });
        }
        if (title.trim().length > 100) {
            return res.status(409).json({ message: 'Title must not exceed 100 characters' });
        }
    }

    if (content !== undefined) {
        if (typeof content !== 'string' || content.trim() === '') {
            return res.status(400).json({ message: 'Content must be a non-empty string' });
        }
    }

    let noteTags;
    if (tags !== undefined) {
        if (!Array.isArray(tags)) {
            return res.status(400).json({ message: 'Tags must be an array' });
        }
        noteTags = [];
        for (let i = 0; i < tags.length; i++) {
            if (typeof tags[i] !== 'string' || tags[i].trim() === '') {
                return res.status(400).json({ message: 'Each tag must be a non-empty string' });
            }
            noteTags.push(tags[i].trim());
        }
        if (noteTags.length > 5) {
            return res.status(409).json({ message: 'A note can have at most 5 tags' });
        }
    }

    if (description !== undefined && typeof description !== 'string') {
        return res.status(400).json({ message: 'Description must be a string' });
    }

    if (isPinned !== undefined && typeof isPinned !== 'boolean') {
        return res.status(400).json({ message: 'isPinned must be true or false' });
    }

    if (isArchived !== undefined && typeof isArchived !== 'boolean') {
        return res.status(400).json({ message: 'isArchived must be true or false' });
    }

    fs.readFile(indexPath, 'utf-8', (err, data) => {
        if (err) {
            return res.status(500).json({ message: 'Error reading index file' });
        }

        let notes;
        try {
            notes = JSON.parse(data);
        } catch (parseErr) {
            return res.status(500).json({ message: 'Error parsing index file' });
        }

        const index = notes.findIndex((item) => item.id === id);

        if (index === -1) {
            return res.status(404).json({ message: 'Note not found' });
        }

        const existingNote = notes[index];
        const updatedNote = {
            id: id,
            title: title !== undefined ? title.trim() : existingNote.title,
            description: description !== undefined ? description.trim() : existingNote.description,
            tags: noteTags !== undefined ? noteTags : existingNote.tags,
            isPinned: isPinned !== undefined ? isPinned : existingNote.isPinned,
            isArchived: isArchived !== undefined ? isArchived : existingNote.isArchived
        };

        const contentPath = path.join(dataDir, `${id}.txt`);

        fs.readFile(contentPath, 'utf-8', (readContentErr, oldContent) => {
            if (readContentErr) {
                return res.status(500).json({ message: 'Error reading content file' });
            }

            const finalContent = content !== undefined ? content.trim() : oldContent;

            fs.writeFile(contentPath, finalContent, 'utf-8', (writeContentErr) => {
                if (writeContentErr) {
                    return res.status(500).json({ message: 'Error writing content file' });
                }

                notes.splice(index, 1, updatedNote);

                fs.writeFile(indexPath, JSON.stringify(notes, null, 2), 'utf-8', (writeIndexErr) => {
                    if (writeIndexErr) {
                        return res.status(500).json({ message: 'Error writing index file' });
                    }

                    res.status(200).json({
                        id: updatedNote.id,
                        title: updatedNote.title,
                        description: updatedNote.description,
                        content: finalContent,
                        tags: updatedNote.tags,
                        isPinned: updatedNote.isPinned,
                        isArchived: updatedNote.isArchived
                    });
                });
            });
        });
    });
});

router.delete('/:id', (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Invalid note id' });
    }

    fs.readFile(indexPath, 'utf-8', (err, data) => {
        if (err) {
            return res.status(500).json({ message: 'Error reading index file' });
        }

        let notes;
        try {
            notes = JSON.parse(data);
        } catch (parseErr) {
            return res.status(500).json({ message: 'Error parsing index file' });
        }

        const index = notes.findIndex((item) => item.id === id);

        if (index === -1) {
            return res.status(404).json({ message: 'Note not found' });
        }

        const contentPath = path.join(dataDir, `${id}.txt`);

        fs.unlink(contentPath, (unlinkErr) => {
            if (unlinkErr) {
                return res.status(500).json({ message: 'Error deleting content file' });
            }

            const deletedNote = notes.splice(index, 1);

            fs.writeFile(indexPath, JSON.stringify(notes, null, 2), 'utf-8', (writeErr) => {
                if (writeErr) {
                    return res.status(500).json({ message: 'Error writing index file' });
                }

                res.status(200).json({
                    message: 'Note deleted successfully',
                    note: deletedNote[0]
                });
            });
        });
    });
});

module.exports = router;
