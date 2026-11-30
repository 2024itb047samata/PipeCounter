from sqlalchemy.dialects.postgresql import insert
from models import BatchSequence


def generate_batch_sequence(db, scan_date):
    stmt = insert(BatchSequence).values(
        scan_date=scan_date,
        last_number=1
    ).on_conflict_do_update(
        index_elements=[BatchSequence.scan_date],
        set_={
            "last_number": BatchSequence.last_number + 1
        }
    ).returning(BatchSequence.last_number)

    return db.execute(stmt).scalar_one()